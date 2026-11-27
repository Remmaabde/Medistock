import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { randomUUID } from 'node:crypto';
import { PERMISSIONS } from '@medistock/contracts';
import { CORRELATION_ID_HEADER, resolveCorrelationId } from '@medistock/observability';
import { JwtAuthGuard, SalesRequest } from '../auth/jwt-auth.guard';
import { PermissionsGuard, RequirePermissions } from '../auth/permissions.guard';
import { PrismaService } from '../prisma/prisma.service';

class RxItemDto {
  @IsUUID()
  medicineId!: string;

  @IsString()
  medicineName!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity!: number;

  @IsString()
  dosageSig!: string;
}

class CreatePrescriptionDto {
  @IsUUID()
  branchId!: string;

  @IsString()
  @MinLength(2)
  patientName!: string;

  @IsOptional()
  @IsString()
  patientPhone?: string;

  @IsString()
  @MinLength(2)
  doctorName!: string;

  @IsOptional()
  @IsString()
  doctorLicense?: string;

  @IsOptional()
  @IsString()
  diagnosisNotes?: string;

  @IsString()
  @MinLength(3)
  dosageInstructions!: string;

  @IsOptional()
  @IsDateString()
  refillReminderDate?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => RxItemDto)
  items!: RxItemDto[];
}

@ApiTags('Doctor e-Prescriptions & Customer Refills')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('api/v1/sales/prescriptions')
export class PrescriptionsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.POS_SELL)
  list(@Req() req: SalesRequest) {
    return this.prisma.withTenantRls(req.user.tenantId, (tx) =>
      tx.prescription.findMany({
        where: { tenantId: req.user.tenantId },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    );
  }

  @Get('code/:rxCode')
  @RequirePermissions(PERMISSIONS.POS_SELL)
  async findByCode(@Param('rxCode') rxCode: string, @Req() req: SalesRequest) {
    const rx = await this.prisma.withTenantRls(req.user.tenantId, (tx) =>
      tx.prescription.findFirst({
        where: { tenantId: req.user.tenantId, rxCode: rxCode.trim().toUpperCase() },
      }),
    );
    if (!rx) throw new NotFoundException('Prescription not found');
    return rx;
  }

  @Post()
  @RequirePermissions(PERMISSIONS.POS_SELL)
  create(@Body() dto: CreatePrescriptionDto, @Req() req: SalesRequest) {
    const rxCode = `RX-${new Date().getFullYear()}-${randomUUID().slice(0, 6).toUpperCase()}`;
    const correlationId = resolveCorrelationId(req.headers[CORRELATION_ID_HEADER]);

    return this.prisma.withTenantRls(req.user.tenantId, async (tx) => {
      const rx = await tx.prescription.create({
        data: {
          tenantId: req.user.tenantId,
          branchId: dto.branchId,
          rxCode,
          patientName: dto.patientName.trim(),
          patientPhone: dto.patientPhone?.trim() || null,
          doctorName: dto.doctorName.trim(),
          doctorLicense: dto.doctorLicense?.trim() || null,
          diagnosisNotes: dto.diagnosisNotes?.trim() || null,
          dosageInstructions: dto.dosageInstructions.trim(),
          refillReminderDate: dto.refillReminderDate ? new Date(dto.refillReminderDate) : null,
          items: dto.items as object,
          createdBy: req.user.sub,
        },
      });

      await tx.outboxEvent.create({
        data: {
          eventType: 'sales.prescription.created',
          eventVersion: '1.0',
          tenantId: req.user.tenantId,
          branchId: dto.branchId,
          correlationId,
          payload: {
            rxId: rx.id,
            rxCode: rx.rxCode,
            patientName: rx.patientName,
            patientPhone: rx.patientPhone,
            doctorName: rx.doctorName,
            dosageInstructions: rx.dosageInstructions,
          },
        },
      });

      return rx;
    });
  }

  @Post(':id/send-refill-reminder')
  @RequirePermissions(PERMISSIONS.POS_SELL)
  async sendRefillReminder(@Param('id', ParseUUIDPipe) id: string, @Req() req: SalesRequest) {
    const correlationId = resolveCorrelationId(req.headers[CORRELATION_ID_HEADER]);
    return this.prisma.withTenantRls(req.user.tenantId, async (tx) => {
      const rx = await tx.prescription.findFirst({
        where: { id, tenantId: req.user.tenantId },
      });
      if (!rx) throw new NotFoundException('Prescription not found');

      await tx.outboxEvent.create({
        data: {
          eventType: 'sales.refill.reminder',
          eventVersion: '1.0',
          tenantId: req.user.tenantId,
          branchId: rx.branchId,
          correlationId,
          payload: {
            rxId: rx.id,
            rxCode: rx.rxCode,
            patientName: rx.patientName,
            patientPhone: rx.patientPhone,
          },
        },
      });

      return { queued: true, rxCode: rx.rxCode };
    });
  }
}
