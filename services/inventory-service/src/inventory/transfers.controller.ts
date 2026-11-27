import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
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
import { IsInt, IsOptional, IsString, IsUUID, Min } from 'class-validator';
import { randomUUID } from 'node:crypto';
import { PERMISSIONS } from '@medistock/contracts';
import { CORRELATION_ID_HEADER, resolveCorrelationId } from '@medistock/observability';
import { InventoryRequest, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard, RequirePermissions } from '../auth/permissions.guard';
import { PrismaService } from '../prisma/prisma.service';

class CreateTransferDto {
  @IsUUID()
  sourceBatchId!: string;

  @IsUUID()
  destinationBranchId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity!: number;

  @IsOptional()
  @IsString()
  notes?: string;
}

@ApiTags('Inter-Branch Stock Transfers')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('api/v1/inventory/transfers')
export class TransfersController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.INVENTORY_READ)
  async list(@Req() req: InventoryRequest) {
    const rows = await this.prisma.withTenantRls(req.user.tenantId, (tx) =>
      tx.stockTransfer.findMany({
        where: { tenantId: req.user.tenantId },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    );
    return rows.map((r) => ({ ...r, purchasePriceEtb: Number(r.purchasePriceEtb) }));
  }

  @Post()
  @RequirePermissions(PERMISSIONS.INVENTORY_ADJUST)
  async initiate(@Body() dto: CreateTransferDto, @Req() req: InventoryRequest) {
    const user = req.user;
    const correlationId = resolveCorrelationId(req.headers[CORRELATION_ID_HEADER]);
    const transferNumber = `TRF-${new Date().getFullYear()}-${randomUUID().slice(0, 6).toUpperCase()}`;

    return this.prisma.withTenantRls(user.tenantId, async (tx) => {
      const locked = await tx.$queryRaw<
        Array<{
          id: string;
          branch_id: string;
          medicine_id: string;
          batch_number: string;
          expiry_date: Date;
          purchase_price_etb: string;
          quantity_available: number;
          status: string;
        }>
      >`
        SELECT id, branch_id, medicine_id, batch_number, expiry_date, purchase_price_etb, quantity_available, status
        FROM batches
        WHERE id = ${dto.sourceBatchId}::uuid AND tenant_id = ${user.tenantId}::uuid
        FOR UPDATE
      `;
      const batch = locked[0];
      if (!batch) throw new NotFoundException('Source batch not found');
      if (batch.branch_id === dto.destinationBranchId) {
        throw new BadRequestException('Destination branch must differ from source branch');
      }
      if (!user.hasAllBranchAccess && !user.allowedBranchIds.includes(batch.branch_id)) {
        throw new ForbiddenException('Not authorized for source branch');
      }
      if (batch.status !== 'ACTIVE' || batch.quantity_available < dto.quantity) {
        throw new ConflictException(`Only ${batch.quantity_available} active units available to transfer`);
      }

      const newAvail = batch.quantity_available - dto.quantity;
      await tx.batch.update({
        where: { id: batch.id },
        data: { quantityAvailable: newAvail },
      });

      const transfer = await tx.stockTransfer.create({
        data: {
          tenantId: user.tenantId,
          transferNumber,
          sourceBranchId: batch.branch_id,
          destinationBranchId: dto.destinationBranchId,
          medicineId: batch.medicine_id,
          sourceBatchId: batch.id,
          batchNumber: batch.batch_number,
          expiryDate: batch.expiry_date,
          purchasePriceEtb: batch.purchase_price_etb,
          quantity: dto.quantity,
          status: 'IN_TRANSIT',
          notes: dto.notes?.trim() || null,
          requestedBy: user.sub,
        },
      });

      await tx.stockMovement.create({
        data: {
          tenantId: user.tenantId,
          branchId: batch.branch_id,
          batchId: batch.id,
          medicineId: batch.medicine_id,
          movementType: 'TRANSFER_OUT',
          quantityDelta: -dto.quantity,
          balanceAfter: newAvail,
          referenceType: 'TRANSFER',
          referenceId: transferNumber,
          reason: dto.notes?.trim() || `Dispatched to branch ${dto.destinationBranchId}`,
          actorId: user.sub,
        },
      });

      await tx.outboxEvent.create({
        data: {
          eventType: 'inventory.transfer.dispatched',
          eventVersion: '1.0',
          tenantId: user.tenantId,
          branchId: batch.branch_id,
          correlationId,
          payload: { transferNumber, quantity: dto.quantity, destinationBranchId: dto.destinationBranchId },
        },
      });

      return { ...transfer, purchasePriceEtb: Number(transfer.purchasePriceEtb) };
    });
  }

  @Post(':id/receive')
  @RequirePermissions(PERMISSIONS.INVENTORY_ADJUST)
  async confirmReceipt(@Param('id', ParseUUIDPipe) id: string, @Req() req: InventoryRequest) {
    const user = req.user;
    const correlationId = resolveCorrelationId(req.headers[CORRELATION_ID_HEADER]);

    return this.prisma.withTenantRls(user.tenantId, async (tx) => {
      const transfer = await tx.stockTransfer.findFirst({
        where: { id, tenantId: user.tenantId },
      });
      if (!transfer) throw new NotFoundException('Transfer not found');
      if (transfer.status !== 'IN_TRANSIT') {
        throw new BadRequestException(`Transfer is already ${transfer.status}`);
      }
      if (!user.hasAllBranchAccess && !user.allowedBranchIds.includes(transfer.destinationBranchId)) {
        throw new ForbiddenException('Not authorized for destination branch');
      }

      const destBatch = await tx.batch.create({
        data: {
          tenantId: user.tenantId,
          branchId: transfer.destinationBranchId,
          medicineId: transfer.medicineId,
          batchNumber: transfer.batchNumber,
          expiryDate: transfer.expiryDate,
          purchasePriceEtb: transfer.purchasePriceEtb,
          quantityReceived: transfer.quantity,
          quantityAvailable: transfer.quantity,
          status: 'ACTIVE',
        },
      });

      await tx.stockMovement.create({
        data: {
          tenantId: user.tenantId,
          branchId: transfer.destinationBranchId,
          batchId: destBatch.id,
          medicineId: transfer.medicineId,
          movementType: 'TRANSFER_IN',
          quantityDelta: transfer.quantity,
          balanceAfter: transfer.quantity,
          referenceType: 'TRANSFER',
          referenceId: transfer.transferNumber,
          reason: `Received from branch ${transfer.sourceBranchId}`,
          actorId: user.sub,
        },
      });

      const updated = await tx.stockTransfer.update({
        where: { id: transfer.id },
        data: { status: 'RECEIVED', receivedBy: user.sub, receivedAt: new Date() },
      });

      await tx.outboxEvent.create({
        data: {
          eventType: 'inventory.transfer.received',
          eventVersion: '1.0',
          tenantId: user.tenantId,
          branchId: transfer.destinationBranchId,
          correlationId,
          payload: { transferNumber: transfer.transferNumber, batchId: destBatch.id, quantity: transfer.quantity },
        },
      });

      return { ...updated, purchasePriceEtb: Number(updated.purchasePriceEtb) };
    });
  }
}
