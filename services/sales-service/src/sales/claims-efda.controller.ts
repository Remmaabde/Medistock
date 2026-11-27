import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ArrayMinSize, IsArray, IsString, IsUUID, MinLength } from 'class-validator';
import { PERMISSIONS } from '@medistock/contracts';
import { CORRELATION_ID_HEADER, resolveCorrelationId } from '@medistock/observability';
import { JwtAuthGuard, SalesRequest } from '../auth/jwt-auth.guard';
import { PermissionsGuard, RequirePermissions } from '../auth/permissions.guard';
import { PrismaService } from '../prisma/prisma.service';

class SettleClaimsDto {
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  saleIds!: string[];

  @IsString()
  @MinLength(2)
  settlementReference!: string;
}

@ApiTags('EFDA Register & CBHI Claims')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('api/v1/sales')
export class ClaimsEfdaController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  @Get('efda-controlled-register')
  @RequirePermissions(PERMISSIONS.REPORT_READ)
  async getEfdaRegister(
    @Req() req: SalesRequest,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const invUrl = this.config.get<string>('INVENTORY_SERVICE_URL', 'http://localhost:3004');
    const batchBalanceMap = new Map<string, number>();

    try {
      const res = await fetch(`${invUrl}/api/v1/inventory/batches`, {
        headers: {
          Authorization: req.headers.authorization || '',
          'x-correlation-id': resolveCorrelationId(req.headers[CORRELATION_ID_HEADER]),
        },
        signal: AbortSignal.timeout(3000),
      });
      if (res.ok) {
        const batches = (await res.json()) as Array<{ id: string; quantityAvailable: number }>;
        for (const b of batches) batchBalanceMap.set(b.id, b.quantityAvailable);
      }
    } catch {
      // graceful if inventory temporarily unavailable
    }

    return this.prisma.withTenantRls(req.user.tenantId, async (tx) => {
      const orders = await tx.salesOrder.findMany({
        where: {
          tenantId: req.user.tenantId,
          items: { some: { isControlledSubstance: true } },
          ...(from || to
            ? {
                createdAt: {
                  ...(from ? { gte: new Date(from) } : {}),
                  ...(to ? { lte: new Date(`${to}T23:59:59.999Z`) } : {}),
                },
              }
            : {}),
        },
        include: {
          items: {
            where: { isControlledSubstance: true },
            include: { batchAllocations: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      const entries: Array<{
        saleId: string;
        date: string;
        receiptNumber: string;
        rxSerial: string | null;
        patientName: string | null;
        patientIdOrPhone: string;
        prescriberName: string | null;
        prescriberLicense: string | null;
        drugAndStrength: string;
        scheduleClass: string;
        batchNumber: string;
        qtyDispensedBase: number;
        remainingBalance: number | null;
        dispenserName: string;
      }> = [];

      for (const o of orders) {
        for (const item of o.items) {
          for (const alloc of item.batchAllocations) {
            entries.push({
              saleId: o.id,
              date: o.createdAt.toISOString(),
              receiptNumber: o.receiptNumber,
              rxSerial: o.prescriptionRef,
              patientName: o.customerName,
              patientIdOrPhone: [o.patientNationalId, o.customerPhone].filter(Boolean).join(' / ') || '-',
              prescriberName: o.prescriberName,
              prescriberLicense: o.prescriberLicense,
              drugAndStrength: `${item.medicineName} ${item.strength}`,
              scheduleClass: item.scheduleClass ?? '',
              batchNumber: alloc.batchNumber,
              qtyDispensedBase: alloc.quantity,
              remainingBalance: batchBalanceMap.get(alloc.batchId) ?? null,
              dispenserName: o.cashierEmail ?? o.cashierId,
            });
          }
        }
      }

      return entries;
    });
  }

  @Get('claims')
  @RequirePermissions(PERMISSIONS.REPORT_READ)
  async listClaims(
    @Req() req: SalesRequest,
    @Query('status') status?: string,
    @Query('payer') payer?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.prisma.withTenantRls(req.user.tenantId, async (tx) => {
      const orders = await tx.salesOrder.findMany({
        where: {
          tenantId: req.user.tenantId,
          paymentMethod: { in: ['CBHI', 'CORPORATE_CREDIT'] },
          ...(status && status !== 'ALL' ? { claimStatus: status } : {}),
          ...(payer ? { payerOrgName: { contains: payer, mode: 'insensitive' } } : {}),
          ...(from || to
            ? {
                createdAt: {
                  ...(from ? { gte: new Date(from) } : {}),
                  ...(to ? { lte: new Date(`${to}T23:59:59.999Z`) } : {}),
                },
              }
            : {}),
        },
        orderBy: { createdAt: 'desc' },
      });

      const byInsurer = new Map<
        string,
        {
          payerOrgName: string;
          claimCount: number;
          unpaidCount: number;
          totalClaimEtb: number;
          unpaidEtb: number;
          settledEtb: number;
        }
      >();

      const claims = orders.map((o) => {
        const payerName = o.payerOrgName || 'Unknown Insurer';
        const insurerAmt = Number(o.insurerAmountEtb);
        const cur = byInsurer.get(payerName) ?? {
          payerOrgName: payerName,
          claimCount: 0,
          unpaidCount: 0,
          totalClaimEtb: 0,
          unpaidEtb: 0,
          settledEtb: 0,
        };
        cur.claimCount += 1;
        cur.totalClaimEtb += insurerAmt;
        if (o.claimStatus === 'UNPAID') {
          cur.unpaidCount += 1;
          cur.unpaidEtb += insurerAmt;
        } else if (o.claimStatus === 'SETTLED') {
          cur.settledEtb += insurerAmt;
        }
        byInsurer.set(payerName, cur);

        return {
          id: o.id,
          receiptNumber: o.receiptNumber,
          paymentMethod: o.paymentMethod,
          payerOrgName: payerName,
          memberInsuranceId: o.memberInsuranceId,
          patientName: o.customerName,
          coveragePercent: o.coveragePercent,
          totalEtb: Number(o.totalEtb),
          insurerAmountEtb: insurerAmt,
          patientCopayEtb: Number(o.patientCopayEtb),
          claimStatus: o.claimStatus,
          settledAt: o.settledAt,
          settlementReference: o.settlementReference,
          createdAt: o.createdAt,
        };
      });

      return {
        insurerGroups: Array.from(byInsurer.values()),
        claims,
      };
    });
  }

  @Post('claims/settle')
  @RequirePermissions(PERMISSIONS.REPORT_READ)
  async settleClaims(@Body() dto: SettleClaimsDto, @Req() req: SalesRequest) {
    const correlationId = resolveCorrelationId(req.headers[CORRELATION_ID_HEADER]);
    return this.prisma.withTenantRls(req.user.tenantId, async (tx) => {
      const target = await tx.salesOrder.findMany({
        where: {
          tenantId: req.user.tenantId,
          id: { in: dto.saleIds },
          claimStatus: 'UNPAID',
        },
      });
      if (target.length === 0) {
        throw new BadRequestException('No unpaid claims found for the selected IDs');
      }

      const settledTotal = target.reduce((s, o) => s + Number(o.insurerAmountEtb), 0);

      await tx.salesOrder.updateMany({
        where: { tenantId: req.user.tenantId, id: { in: target.map((t) => t.id) } },
        data: {
          claimStatus: 'SETTLED',
          settledAt: new Date(),
          settlementReference: dto.settlementReference.trim(),
        },
      });

      await tx.outboxEvent.create({
        data: {
          eventType: 'sales.claims.settled',
          eventVersion: '1.0',
          tenantId: req.user.tenantId,
          correlationId,
          payload: {
            settledCount: target.length,
            settledTotalEtb: settledTotal,
            settlementReference: dto.settlementReference.trim(),
          },
        },
      });

      return {
        settledCount: target.length,
        settledTotalEtb: settledTotal,
        settlementReference: dto.settlementReference.trim(),
      };
    });
  }
}
