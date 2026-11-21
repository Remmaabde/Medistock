import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@medistock/contracts';
import { JwtAuthGuard, ReportingRequest } from '../auth/jwt-auth.guard';
import { PermissionsGuard, RequirePermissions } from '../auth/permissions.guard';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('Reporting & Audit Trail')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('api/v1/reports')
export class ReportsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('overview')
  @RequirePermissions(PERMISSIONS.REPORT_READ)
  async overview(@Req() req: ReportingRequest, @Query('branchId') branchId?: string) {
    return this.prisma.withTenantRls(req.user.tenantId, async (tx) => {
      const summaries = await tx.dailySalesSummary.findMany({
        where: {
          tenantId: req.user.tenantId,
          ...(branchId ? { branchId } : {}),
        },
        orderBy: { summaryDate: 'asc' },
        take: 30,
      });

      const mapped = summaries.map((s) => ({
        summaryDate: s.summaryDate.toISOString().slice(0, 10),
        branchId: s.branchId,
        orderCount: s.orderCount,
        grossSalesEtb: Number(s.grossSalesEtb),
        discountEtb: Number(s.discountEtb),
        taxEtb: Number(s.taxEtb),
        netSalesEtb: Number(s.netSalesEtb),
        refundTotalEtb: Number(s.refundTotalEtb),
        cashTotalEtb: Number(s.cashTotalEtb),
        telebirrEtb: Number(s.telebirrEtb),
        otherDigitalEtb: Number(s.otherDigitalEtb),
      }));

      const totals = mapped.reduce(
        (acc, row) => ({
          orderCount: acc.orderCount + row.orderCount,
          netSalesEtb: acc.netSalesEtb + row.netSalesEtb,
          taxEtb: acc.taxEtb + row.taxEtb,
          refundTotalEtb: acc.refundTotalEtb + row.refundTotalEtb,
          cashTotalEtb: acc.cashTotalEtb + row.cashTotalEtb,
          telebirrEtb: acc.telebirrEtb + row.telebirrEtb,
          otherDigitalEtb: acc.otherDigitalEtb + row.otherDigitalEtb,
        }),
        {
          orderCount: 0,
          netSalesEtb: 0,
          taxEtb: 0,
          refundTotalEtb: 0,
          cashTotalEtb: 0,
          telebirrEtb: 0,
          otherDigitalEtb: 0,
        },
      );

      return { totals, dailySeries: mapped };
    });
  }

  @Get('audit-trail')
  @RequirePermissions(PERMISSIONS.AUDIT_READ)
  async auditTrail(@Req() req: ReportingRequest) {
    return this.prisma.withTenantRls(req.user.tenantId, (tx) =>
      tx.auditTrailEntry.findMany({
        where: { tenantId: req.user.tenantId },
        orderBy: { occurredAt: 'desc' },
        take: 100,
      }),
    );
  }
}
