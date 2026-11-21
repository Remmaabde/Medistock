import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthenticatedJwtUser } from '../auth/jwt-auth.guard';
import {
  AdjustStockDto,
  CreateRecallDto,
  ReceiveBatchDto,
  ReceiveBulkBatchesDto,
  ReservationActionDto,
  ReserveStockDto,
  ReturnRestockDto,
} from './dto/inventory.dto';

interface LockedBatchRow {
  id: string;
  batch_number: string;
  expiry_date: Date;
  quantity_available: number;
  quantity_reserved: number;
}

@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaService) {}

  private assertBranchAccess(user: AuthenticatedJwtUser, branchId: string) {
    if (!user.hasAllBranchAccess && !user.allowedBranchIds.includes(branchId)) {
      throw new ForbiddenException('You are not authorized for this branch');
    }
  }

  async listBatches(
    user: AuthenticatedJwtUser,
    filters: { branchId?: string; medicineId?: string; status?: string },
  ) {
    if (filters.branchId) {
      this.assertBranchAccess(user, filters.branchId);
    }

    return this.prisma.withTenantRls(user.tenantId, async (tx) => {
      const batches = await tx.batch.findMany({
        where: {
          tenantId: user.tenantId,
          ...(filters.branchId
            ? { branchId: filters.branchId }
            : !user.hasAllBranchAccess
              ? { branchId: { in: user.allowedBranchIds } }
              : {}),
          ...(filters.medicineId ? { medicineId: filters.medicineId } : {}),
          ...(filters.status ? { status: filters.status } : {}),
        },
        orderBy: [{ expiryDate: 'asc' }, { receivedAt: 'asc' }],
      });

      return batches.map((b) => ({
        ...b,
        purchasePriceEtb: Number(b.purchasePriceEtb),
      }));
    });
  }

  async getBranchStockSummary(user: AuthenticatedJwtUser, branchId: string) {
    this.assertBranchAccess(user, branchId);
    return this.prisma.withTenantRls(user.tenantId, async (tx) => {
      const rows = await tx.$queryRaw<
        Array<{
          medicine_id: string;
          sellable_qty: bigint;
          reserved_qty: bigint;
          earliest_expiry: Date | null;
        }>
      >`
        SELECT
          medicine_id,
          COALESCE(SUM(CASE WHEN status = 'ACTIVE' AND expiry_date > (NOW() AT TIME ZONE 'Africa/Addis_Ababa')::date THEN quantity_available ELSE 0 END), 0) AS sellable_qty,
          COALESCE(SUM(quantity_reserved), 0) AS reserved_qty,
          MIN(CASE WHEN status = 'ACTIVE' AND quantity_available > 0 AND expiry_date > (NOW() AT TIME ZONE 'Africa/Addis_Ababa')::date THEN expiry_date ELSE NULL END) AS earliest_expiry
        FROM batches
        WHERE tenant_id = ${user.tenantId}::uuid
          AND branch_id = ${branchId}::uuid
        GROUP BY medicine_id
      `;

      return rows.map((r) => ({
        medicineId: r.medicine_id,
        sellableQty: Number(r.sellable_qty),
        reservedQty: Number(r.reserved_qty),
        earliestExpiry: r.earliest_expiry,
      }));
    });
  }

  async getExpiryDashboard(user: AuthenticatedJwtUser, branchId?: string) {
    if (branchId) this.assertBranchAccess(user, branchId);

    return this.prisma.withTenantRls(user.tenantId, async (tx) => {
      const batches = await tx.batch.findMany({
        where: {
          tenantId: user.tenantId,
          ...(branchId
            ? { branchId }
            : !user.hasAllBranchAccess
              ? { branchId: { in: user.allowedBranchIds } }
              : {}),
          OR: [{ quantityAvailable: { gt: 0 } }, { status: { in: ['QUARANTINED', 'RECALLED', 'EXPIRED'] } }],
        },
        orderBy: { expiryDate: 'asc' },
      });

      const now = new Date();
      const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

      const expired: typeof batches = [];
      const critical30: typeof batches = [];
      const warning90: typeof batches = [];
      const quarantinedOrRecalled: typeof batches = [];

      for (const b of batches) {
        if (b.status === 'QUARANTINED' || b.status === 'RECALLED') {
          quarantinedOrRecalled.push(b);
          continue;
        }
        const diffDays = Math.ceil((b.expiryDate.getTime() - todayUtc.getTime()) / 86_400_000);
        if (diffDays <= 0 || b.status === 'EXPIRED') {
          expired.push(b);
        } else if (diffDays <= 30) {
          critical30.push(b);
        } else if (diffDays <= 90) {
          warning90.push(b);
        }
      }

      const mapPrice = (list: typeof batches) =>
        list.map((b) => ({ ...b, purchasePriceEtb: Number(b.purchasePriceEtb) }));

      return {
        expired: mapPrice(expired),
        critical30Days: mapPrice(critical30),
        warning90Days: mapPrice(warning90),
        quarantinedOrRecalled: mapPrice(quarantinedOrRecalled),
      };
    });
  }

  async receiveBatch(user: AuthenticatedJwtUser, dto: ReceiveBatchDto, correlationId: string) {
    this.assertBranchAccess(user, dto.branchId);
    const expiryDate = new Date(dto.expiryDate);
    if (Number.isNaN(expiryDate.getTime())) {
      throw new BadRequestException('Invalid expiryDate');
    }

    return this.prisma.withTenantRls(user.tenantId, async (tx) => {
      const batch = await tx.batch.create({
        data: {
          tenantId: user.tenantId,
          branchId: dto.branchId,
          medicineId: dto.medicineId,
          supplierId: dto.supplierId ?? null,
          batchNumber: dto.batchNumber.trim(),
          manufacturingDate: dto.manufacturingDate ? new Date(dto.manufacturingDate) : null,
          expiryDate,
          purchasePriceEtb: dto.purchasePriceEtb,
          quantityReceived: dto.quantity,
          quantityAvailable: dto.quantity,
          status: 'ACTIVE',
        },
      });

      await tx.stockMovement.create({
        data: {
          tenantId: user.tenantId,
          branchId: dto.branchId,
          batchId: batch.id,
          medicineId: dto.medicineId,
          movementType: dto.referenceType === 'GRN' ? 'RECEIPT_GRN' : 'RECEIPT_MANUAL',
          quantityDelta: dto.quantity,
          balanceAfter: dto.quantity,
          referenceType: dto.referenceType ?? 'OPENING_STOCK',
          referenceId: dto.referenceId ?? batch.id,
          reason: dto.notes?.trim() || 'Batch received into inventory',
          actorId: user.sub,
        },
      });

      await tx.outboxEvent.create({
        data: {
          eventType: 'inventory.batch.received',
          eventVersion: '1.0',
          tenantId: user.tenantId,
          branchId: dto.branchId,
          correlationId,
          payload: {
            batchId: batch.id,
            medicineId: batch.medicineId,
            batchNumber: batch.batchNumber,
            quantity: dto.quantity,
            expiryDate: batch.expiryDate.toISOString(),
          },
        },
      });

      return { ...batch, purchasePriceEtb: Number(batch.purchasePriceEtb) };
    });
  }

  async receiveBulkBatches(
    user: AuthenticatedJwtUser,
    dto: ReceiveBulkBatchesDto,
    correlationId: string,
  ) {
    this.assertBranchAccess(user, dto.branchId);

    return this.prisma.withTenantRls(user.tenantId, async (tx) => {
      const existingMovements = await tx.stockMovement.findMany({
        where: {
          tenantId: user.tenantId,
          referenceType: dto.referenceType,
          referenceId: dto.referenceId,
        },
        include: { batch: true },
      });

      if (existingMovements.length > 0) {
        return {
          idempotentReplay: true,
          batches: existingMovements.map((m) => ({
            ...m.batch,
            purchasePriceEtb: Number(m.batch.purchasePriceEtb),
          })),
        };
      }

      const createdBatches = [];
      for (const item of dto.items) {
        const expiryDate = new Date(item.expiryDate);
        if (Number.isNaN(expiryDate.getTime())) {
          throw new BadRequestException(`Invalid expiryDate for batch ${item.batchNumber}`);
        }

        const batch = await tx.batch.create({
          data: {
            tenantId: user.tenantId,
            branchId: dto.branchId,
            medicineId: item.medicineId,
            supplierId: dto.supplierId ?? null,
            batchNumber: item.batchNumber.trim(),
            manufacturingDate: item.manufacturingDate ? new Date(item.manufacturingDate) : null,
            expiryDate,
            purchasePriceEtb: item.purchasePriceEtb,
            quantityReceived: item.quantity,
            quantityAvailable: item.quantity,
            status: 'ACTIVE',
          },
        });

        await tx.stockMovement.create({
          data: {
            tenantId: user.tenantId,
            branchId: dto.branchId,
            batchId: batch.id,
            medicineId: item.medicineId,
            movementType: 'RECEIPT_GRN',
            quantityDelta: item.quantity,
            balanceAfter: item.quantity,
            referenceType: dto.referenceType,
            referenceId: dto.referenceId,
            reason: dto.notes?.trim() || `Goods received via ${dto.referenceId}`,
            actorId: user.sub,
          },
        });

        createdBatches.push({
          ...batch,
          purchasePriceEtb: Number(batch.purchasePriceEtb),
        });
      }

      await tx.outboxEvent.create({
        data: {
          eventType: 'inventory.grn.batches_received',
          eventVersion: '1.0',
          tenantId: user.tenantId,
          branchId: dto.branchId,
          correlationId,
          payload: {
            referenceType: dto.referenceType,
            referenceId: dto.referenceId,
            batchCount: createdBatches.length,
          },
        },
      });

      return { idempotentReplay: false, batches: createdBatches };
    });
  }

  /**
   * FEFO Engine with pessimistic PostgreSQL row-level locking (SELECT ... FOR UPDATE).
   * Guarantees earliest-expiring eligible stock is allocated and prevents overselling under concurrency.
   */
  async reserveStockFefo(
    user: AuthenticatedJwtUser,
    dto: ReserveStockDto,
    correlationId: string,
  ) {
    this.assertBranchAccess(user, dto.branchId);
    const expiresAt = new Date(Date.now() + (dto.ttlSeconds ?? 300) * 1000);

    return this.prisma.withTenantRls(user.tenantId, async (tx) => {
      // Idempotency check: if already reserved for this ref, return existing allocations
      const existing = await tx.stockReservation.findMany({
        where: {
          tenantId: user.tenantId,
          reservationRef: dto.reservationRef,
        },
        include: { batch: true },
      });

      if (existing.length > 0) {
        return {
          reservationRef: dto.reservationRef,
          idempotentReplay: true,
          allocations: existing.map((r) => ({
            reservationId: r.id,
            batchId: r.batchId,
            batchNumber: r.batch.batchNumber,
            expiryDate: r.batch.expiryDate,
            medicineId: r.medicineId,
            quantity: r.quantity,
            status: r.status,
          })),
        };
      }

      const allocations: Array<{
        reservationId: string;
        batchId: string;
        batchNumber: string;
        expiryDate: Date;
        medicineId: string;
        quantity: number;
      }> = [];

      // Deterministic medicine ordering prevents cross-item deadlocks
      const sortedItems = [...dto.items].sort((a, b) =>
        a.medicineId.localeCompare(b.medicineId),
      );

      for (const item of sortedItems) {
        const eligibleBatches = await tx.$queryRaw<LockedBatchRow[]>`
          SELECT id, batch_number, expiry_date, quantity_available, quantity_reserved
          FROM batches
          WHERE tenant_id = ${user.tenantId}::uuid
            AND branch_id = ${dto.branchId}::uuid
            AND medicine_id = ${item.medicineId}::uuid
            AND status = 'ACTIVE'
            AND expiry_date > (NOW() AT TIME ZONE 'Africa/Addis_Ababa')::date
            AND quantity_available > 0
          ORDER BY expiry_date ASC, received_at ASC, id ASC
          FOR UPDATE
        `;

        const totalAvailable = eligibleBatches.reduce((sum, b) => sum + b.quantity_available, 0);
        if (totalAvailable < item.quantity) {
          throw new ConflictException(
            `Insufficient non-expired stock for medicine ${item.medicineId}: requested ${item.quantity}, available ${totalAvailable}`,
          );
        }

        let remaining = item.quantity;
        for (const batch of eligibleBatches) {
          if (remaining <= 0) break;
          const take = Math.min(remaining, batch.quantity_available);
          const newAvailable = batch.quantity_available - take;

          await tx.batch.update({
            where: { id: batch.id },
            data: {
              quantityAvailable: { decrement: take },
              quantityReserved: { increment: take },
            },
          });

          const reservation = await tx.stockReservation.create({
            data: {
              tenantId: user.tenantId,
              branchId: dto.branchId,
              batchId: batch.id,
              medicineId: item.medicineId,
              reservationRef: dto.reservationRef,
              quantity: take,
              status: 'RESERVED',
              expiresAt,
            },
          });

          await tx.stockMovement.create({
            data: {
              tenantId: user.tenantId,
              branchId: dto.branchId,
              batchId: batch.id,
              medicineId: item.medicineId,
              movementType: 'SALE_RESERVE',
              quantityDelta: -take,
              balanceAfter: newAvailable,
              referenceType: 'RESERVATION',
              referenceId: dto.reservationRef,
              reason: 'FEFO reservation for POS checkout',
              actorId: user.sub,
            },
          });

          allocations.push({
            reservationId: reservation.id,
            batchId: batch.id,
            batchNumber: batch.batch_number,
            expiryDate: batch.expiry_date,
            medicineId: item.medicineId,
            quantity: take,
          });

          remaining -= take;
        }
      }

      await tx.outboxEvent.create({
        data: {
          eventType: 'inventory.stock.reserved',
          eventVersion: '1.0',
          tenantId: user.tenantId,
          branchId: dto.branchId,
          correlationId,
          payload: { reservationRef: dto.reservationRef, allocations },
        },
      });

      return {
        reservationRef: dto.reservationRef,
        idempotentReplay: false,
        allocations,
      };
    });
  }

  async commitReservation(
    user: AuthenticatedJwtUser,
    dto: ReservationActionDto,
    correlationId: string,
  ) {
    this.assertBranchAccess(user, dto.branchId);

    return this.prisma.withTenantRls(user.tenantId, async (tx) => {
      const reservations = await tx.stockReservation.findMany({
        where: {
          tenantId: user.tenantId,
          branchId: dto.branchId,
          reservationRef: dto.reservationRef,
        },
        include: { batch: true },
      });

      if (reservations.length === 0) {
        throw new NotFoundException('Reservation not found');
      }

      if (reservations.every((r) => r.status === 'COMMITTED')) {
        return { reservationRef: dto.reservationRef, status: 'COMMITTED', idempotentReplay: true };
      }

      for (const res of reservations) {
        if (res.status !== 'RESERVED') continue;

        const updatedBatch = await tx.batch.update({
          where: { id: res.batchId },
          data: {
            quantityReserved: { decrement: res.quantity },
          },
        });

        await tx.stockReservation.update({
          where: { id: res.id },
          data: { status: 'COMMITTED' },
        });

        await tx.stockMovement.create({
          data: {
            tenantId: user.tenantId,
            branchId: dto.branchId,
            batchId: res.batchId,
            medicineId: res.medicineId,
            movementType: 'SALE_COMMIT',
            quantityDelta: 0,
            balanceAfter: updatedBatch.quantityAvailable,
            referenceType: 'SALE',
            referenceId: dto.reservationRef,
            reason: 'Reserved stock committed on completed sale',
            actorId: user.sub,
          },
        });
      }

      await tx.outboxEvent.create({
        data: {
          eventType: 'inventory.stock.committed',
          eventVersion: '1.0',
          tenantId: user.tenantId,
          branchId: dto.branchId,
          correlationId,
          payload: { reservationRef: dto.reservationRef },
        },
      });

      return { reservationRef: dto.reservationRef, status: 'COMMITTED', idempotentReplay: false };
    });
  }

  async releaseReservation(user: AuthenticatedJwtUser, dto: ReservationActionDto) {
    this.assertBranchAccess(user, dto.branchId);

    return this.prisma.withTenantRls(user.tenantId, async (tx) => {
      const reservations = await tx.stockReservation.findMany({
        where: {
          tenantId: user.tenantId,
          branchId: dto.branchId,
          reservationRef: dto.reservationRef,
        },
      });

      if (reservations.length === 0) {
        throw new NotFoundException('Reservation not found');
      }

      for (const res of reservations) {
        if (res.status !== 'RESERVED') continue;

        const updatedBatch = await tx.batch.update({
          where: { id: res.batchId },
          data: {
            quantityAvailable: { increment: res.quantity },
            quantityReserved: { decrement: res.quantity },
          },
        });

        await tx.stockReservation.update({
          where: { id: res.id },
          data: { status: 'RELEASED' },
        });

        await tx.stockMovement.create({
          data: {
            tenantId: user.tenantId,
            branchId: dto.branchId,
            batchId: res.batchId,
            medicineId: res.medicineId,
            movementType: 'SALE_RELEASE',
            quantityDelta: res.quantity,
            balanceAfter: updatedBatch.quantityAvailable,
            referenceType: 'RESERVATION_RELEASE',
            referenceId: dto.reservationRef,
            reason: 'Reservation released back to sellable stock',
            actorId: user.sub,
          },
        });
      }

      return { reservationRef: dto.reservationRef, status: 'RELEASED' };
    });
  }

  async adjustBatch(
    user: AuthenticatedJwtUser,
    batchId: string,
    dto: AdjustStockDto,
    correlationId: string,
  ) {
    return this.prisma.withTenantRls(user.tenantId, async (tx) => {
      const batch = await tx.batch.findFirst({
        where: { id: batchId, tenantId: user.tenantId },
      });
      if (!batch) throw new NotFoundException('Batch not found');
      this.assertBranchAccess(user, batch.branchId);

      let delta = 0;
      let damagedDelta = 0;
      let nextStatus = batch.status;

      if (dto.adjustmentType === 'ADJUSTMENT_IN' || dto.adjustmentType === 'COUNT_VARIANCE') {
        delta = dto.quantity;
      } else {
        if (batch.quantityAvailable < dto.quantity) {
          throw new ConflictException(
            `Cannot deduct ${dto.quantity} units; only ${batch.quantityAvailable} available`,
          );
        }
        delta = -dto.quantity;
        if (dto.adjustmentType === 'DAMAGE') {
          damagedDelta = dto.quantity;
        }
        if (dto.adjustmentType === 'QUARANTINE') {
          nextStatus = 'QUARANTINED';
        }
      }

      const updated = await tx.batch.update({
        where: { id: batch.id },
        data: {
          quantityAvailable: { increment: delta },
          quantityDamaged: { increment: damagedDelta },
          status: nextStatus,
          quarantineReason: nextStatus === 'QUARANTINED' ? dto.reason : batch.quarantineReason,
        },
      });

      await tx.stockMovement.create({
        data: {
          tenantId: user.tenantId,
          branchId: batch.branchId,
          batchId: batch.id,
          medicineId: batch.medicineId,
          movementType: dto.adjustmentType,
          quantityDelta: delta,
          balanceAfter: updated.quantityAvailable,
          referenceType: 'MANUAL_ADJUSTMENT',
          referenceId: batch.id,
          reason: dto.reason,
          actorId: user.sub,
        },
      });

      await tx.outboxEvent.create({
        data: {
          eventType: 'inventory.stock.adjusted',
          eventVersion: '1.0',
          tenantId: user.tenantId,
          branchId: batch.branchId,
          correlationId,
          payload: {
            batchId: batch.id,
            adjustmentType: dto.adjustmentType,
            quantityDelta: delta,
            reason: dto.reason,
          },
        },
      });

      return { ...updated, purchasePriceEtb: Number(updated.purchasePriceEtb) };
    });
  }

  async recallBatch(user: AuthenticatedJwtUser, dto: CreateRecallDto, correlationId: string) {
    const batchNumber = dto.batchNumber.trim();
    return this.prisma.withTenantRls(user.tenantId, async (tx) => {
      const matching = await tx.batch.findMany({
        where: {
          tenantId: user.tenantId,
          batchNumber,
          ...(dto.medicineId ? { medicineId: dto.medicineId } : {}),
          status: { not: 'RECALLED' },
        },
      });

      let totalQty = 0;
      for (const b of matching) {
        totalQty += b.quantityAvailable;
        await tx.batch.update({
          where: { id: b.id },
          data: {
            status: 'RECALLED',
            quarantineReason: dto.reason,
          },
        });
        await tx.stockMovement.create({
          data: {
            tenantId: user.tenantId,
            branchId: b.branchId,
            batchId: b.id,
            medicineId: b.medicineId,
            movementType: 'RECALL',
            quantityDelta: 0,
            balanceAfter: b.quantityAvailable,
            referenceType: 'RECALL',
            referenceId: dto.efdaReference ?? batchNumber,
            reason: dto.reason,
            actorId: user.sub,
          },
        });
      }

      const recall = await tx.medicineRecall.create({
        data: {
          tenantId: user.tenantId,
          medicineId: dto.medicineId ?? null,
          batchNumber,
          efdaReference: dto.efdaReference?.trim() || null,
          recallReason: dto.reason,
          affectedBatchCount: matching.length,
          totalQuarantinedQty: totalQty,
          createdBy: user.sub,
        },
      });

      await tx.outboxEvent.create({
        data: {
          eventType: 'inventory.batch.recalled',
          eventVersion: '1.0',
          tenantId: user.tenantId,
          correlationId,
          payload: {
            recallId: recall.id,
            batchNumber,
            affectedBatchCount: matching.length,
            totalQuarantinedQty: totalQty,
            efdaReference: dto.efdaReference,
          },
        },
      });

      return recall;
    });
  }

  async restockReturn(user: AuthenticatedJwtUser, dto: ReturnRestockDto, correlationId: string) {
    this.assertBranchAccess(user, dto.branchId);
    return this.prisma.withTenantRls(user.tenantId, async (tx) => {
      const batch = await tx.batch.findFirst({
        where: { id: dto.batchId, tenantId: user.tenantId, branchId: dto.branchId },
      });
      if (!batch) throw new NotFoundException('Original batch not found');

      const isResellable = dto.condition === 'RESELLABLE' && batch.status === 'ACTIVE';
      const updated = await tx.batch.update({
        where: { id: batch.id },
        data: isResellable
          ? { quantityAvailable: { increment: dto.quantity } }
          : { quantityDamaged: { increment: dto.quantity } },
      });

      await tx.stockMovement.create({
        data: {
          tenantId: user.tenantId,
          branchId: dto.branchId,
          batchId: batch.id,
          medicineId: batch.medicineId,
          movementType: isResellable ? 'RETURN_RESTOCK' : 'RETURN_DAMAGED',
          quantityDelta: isResellable ? dto.quantity : 0,
          balanceAfter: updated.quantityAvailable,
          referenceType: 'SALES_RETURN',
          referenceId: dto.referenceId,
          reason: dto.reason ?? `Return (${dto.condition})`,
          actorId: user.sub,
        },
      });

      await tx.outboxEvent.create({
        data: {
          eventType: 'inventory.return.processed',
          eventVersion: '1.0',
          tenantId: user.tenantId,
          branchId: dto.branchId,
          correlationId,
          payload: { batchId: batch.id, condition: dto.condition, quantity: dto.quantity },
        },
      });

      return { ...updated, purchasePriceEtb: Number(updated.purchasePriceEtb) };
    });
  }

  async getBatchMovements(user: AuthenticatedJwtUser, batchId: string) {
    return this.prisma.withTenantRls(user.tenantId, async (tx) => {
      const batch = await tx.batch.findFirst({
        where: { id: batchId, tenantId: user.tenantId },
      });
      if (!batch) throw new NotFoundException('Batch not found');
      this.assertBranchAccess(user, batch.branchId);

      return tx.stockMovement.findMany({
        where: { batchId: batch.id, tenantId: user.tenantId },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
    });
  }
}
