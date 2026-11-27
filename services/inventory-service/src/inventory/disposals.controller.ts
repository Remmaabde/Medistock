import {
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Body,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MinLength } from 'class-validator';
import { PERMISSIONS } from '@medistock/contracts';
import { CORRELATION_ID_HEADER, resolveCorrelationId } from '@medistock/observability';
import { InventoryRequest, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard, RequirePermissions } from '../auth/permissions.guard';
import { PrismaService } from '../prisma/prisma.service';

class DisposeBatchDto {
  @IsIn(['INCINERATION', 'RETURN_TO_SUPPLIER_EPSS', 'EFDA_WITNESSED_DESTRUCTION'])
  disposalMethod!: string;

  @IsString()
  @MinLength(2)
  witnessName!: string;

  @IsOptional()
  @IsString()
  efdaCertificateRef?: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

@ApiTags('EFDA Batch Disposal & Destruction Log')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('api/v1/inventory')
export class DisposalsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('disposals')
  @RequirePermissions(PERMISSIONS.INVENTORY_READ)
  list(@Req() req: InventoryRequest) {
    return this.prisma.withTenantRls(req.user.tenantId, (tx) =>
      tx.batchDisposal.findMany({
        where: { tenantId: req.user.tenantId },
        orderBy: { disposedAt: 'desc' },
        take: 100,
      }),
    );
  }

  @Post('batches/:id/dispose')
  @RequirePermissions(PERMISSIONS.INVENTORY_RECALL)
  disposeBatch(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DisposeBatchDto,
    @Req() req: InventoryRequest,
  ) {
    const user = req.user;
    const correlationId = resolveCorrelationId(req.headers[CORRELATION_ID_HEADER]);

    return this.prisma.withTenantRls(user.tenantId, async (tx) => {
      const batch = await tx.batch.findFirst({ where: { id, tenantId: user.tenantId } });
      if (!batch) throw new NotFoundException('Batch not found');
      if (!user.hasAllBranchAccess && !user.allowedBranchIds.includes(batch.branchId)) {
        throw new ForbiddenException('Not authorized for this branch');
      }
      if (batch.status === 'DISPOSED') {
        throw new ConflictException('Batch is already disposed');
      }

      const qtyDisposed = batch.quantityAvailable + batch.quantityDamaged;
      if (qtyDisposed <= 0) {
        throw new ConflictException('Batch has zero remaining balance to dispose');
      }

      await tx.batch.update({
        where: { id: batch.id },
        data: {
          quantityAvailable: 0,
          quantityDamaged: 0,
          status: 'DISPOSED',
          quarantineReason: dto.notes || `Disposed via ${dto.disposalMethod}`,
        },
      });

      const disposal = await tx.batchDisposal.create({
        data: {
          tenantId: user.tenantId,
          branchId: batch.branchId,
          batchId: batch.id,
          medicineId: batch.medicineId,
          batchNumber: batch.batchNumber,
          quantityDisposed: qtyDisposed,
          disposalMethod: dto.disposalMethod,
          efdaCertificateRef: dto.efdaCertificateRef?.trim() || null,
          witnessName: dto.witnessName.trim(),
          notes: dto.notes?.trim() || null,
          disposedBy: user.sub,
        },
      });

      await tx.stockMovement.create({
        data: {
          tenantId: user.tenantId,
          branchId: batch.branchId,
          batchId: batch.id,
          medicineId: batch.medicineId,
          movementType: 'EXPIRY_WRITEOFF',
          quantityDelta: -batch.quantityAvailable,
          balanceAfter: 0,
          referenceType: 'EFDA_DISPOSAL',
          referenceId: dto.efdaCertificateRef || disposal.id,
          reason: `Disposed (${dto.disposalMethod}) Witness: ${dto.witnessName}`,
          actorId: user.sub,
        },
      });

      await tx.outboxEvent.create({
        data: {
          eventType: 'inventory.batch.disposed',
          eventVersion: '1.0',
          tenantId: user.tenantId,
          branchId: batch.branchId,
          correlationId,
          payload: {
            batchId: batch.id,
            batchNumber: batch.batchNumber,
            quantityDisposed: qtyDisposed,
            disposalMethod: dto.disposalMethod,
            witnessName: dto.witnessName,
          },
        },
      });

      return disposal;
    });
  }
}
