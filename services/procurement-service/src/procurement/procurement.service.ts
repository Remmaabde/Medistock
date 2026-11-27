import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuthenticatedJwtUser } from '../auth/jwt-auth.guard';
import {
  CreateGrnDto,
  CreatePurchaseOrderDto,
  CreateSupplierDto,
  RecordSupplierPaymentDto,
} from './dto/procurement.dto';

@Injectable()
export class ProcurementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  private assertBranchAccess(user: AuthenticatedJwtUser, branchId: string) {
    if (!user.hasAllBranchAccess && !user.allowedBranchIds.includes(branchId)) {
      throw new ForbiddenException('You are not authorized for this branch');
    }
  }

  async listSuppliers(tenantId: string) {
    return this.prisma.withTenantRls(tenantId, async (tx) => {
      return tx.supplier.findMany({
        where: { tenantId, isActive: true },
        orderBy: { name: 'asc' },
      });
    });
  }

  async createSupplier(tenantId: string, dto: CreateSupplierDto) {
    const code = dto.code.trim().toUpperCase();
    return this.prisma.withTenantRls(tenantId, async (tx) => {
      const dup = await tx.supplier.findFirst({ where: { tenantId, code } });
      if (dup) throw new ConflictException(`Supplier code ${code} already exists`);

      return tx.supplier.create({
        data: {
          tenantId,
          code,
          name: dto.name.trim(),
          tinNumber: dto.tinNumber?.trim() || null,
          efdaLicenseNumber: dto.efdaLicenseNumber?.trim() || null,
          contactPerson: dto.contactPerson?.trim() || null,
          phone: dto.phone?.trim() || null,
          email: dto.email?.trim() || null,
          city: dto.city?.trim() || null,
          paymentTerms: dto.paymentTerms ?? 'NET_30',
        },
      });
    });
  }

  async listPurchaseOrders(user: AuthenticatedJwtUser, branchId?: string) {
    if (branchId) this.assertBranchAccess(user, branchId);
    return this.prisma.withTenantRls(user.tenantId, async (tx) => {
      const pos = await tx.purchaseOrder.findMany({
        where: {
          tenantId: user.tenantId,
          ...(branchId
            ? { branchId }
            : !user.hasAllBranchAccess
              ? { branchId: { in: user.allowedBranchIds } }
              : {}),
        },
        include: { supplier: true, items: true },
        orderBy: { createdAt: 'desc' },
      });

      return pos.map((po) => ({
        ...po,
        totalEstimatedEtb: Number(po.totalEstimatedEtb),
        amountPaidEtb: Number(po.amountPaidEtb),
        balanceDueEtb: Number(po.balanceDueEtb),
        items: po.items.map((i) => ({ ...i, unitCostEtb: Number(i.unitCostEtb) })),
      }));
    });
  }

  async createPurchaseOrder(
    user: AuthenticatedJwtUser,
    dto: CreatePurchaseOrderDto,
    correlationId: string,
  ) {
    this.assertBranchAccess(user, dto.branchId);
    const totalEstimatedEtb = dto.items.reduce(
      (sum, i) => sum + i.quantityOrdered * i.unitCostEtb,
      0,
    );
    const poNumber = `PO-${new Date().getFullYear()}-${randomUUID().slice(0, 6).toUpperCase()}`;

    return this.prisma.withTenantRls(user.tenantId, async (tx) => {
      const supplier = await tx.supplier.findFirst({
        where: { id: dto.supplierId, tenantId: user.tenantId },
      });
      if (!supplier) throw new NotFoundException('Supplier not found');

      // IMPORTANT: Creating a PO NEVER alters Inventory batches!
      const po = await tx.purchaseOrder.create({
        data: {
          tenantId: user.tenantId,
          branchId: dto.branchId,
          supplierId: dto.supplierId,
          poNumber,
          status: 'DRAFT',
          expectedDeliveryDate: dto.expectedDeliveryDate
            ? new Date(dto.expectedDeliveryDate)
            : null,
          totalEstimatedEtb,
          paymentTermsDays: dto.paymentTermsDays ?? 30,
          balanceDueEtb: totalEstimatedEtb,
          dueDate: new Date(Date.now() + (dto.paymentTermsDays ?? 30) * 86400000),
          notes: dto.notes?.trim() || null,
          createdBy: user.sub,
          items: {
            create: dto.items.map((item) => ({
              tenantId: user.tenantId,
              medicineId: item.medicineId,
              quantityOrdered: item.quantityOrdered,
              unitCostEtb: item.unitCostEtb,
            })),
          },
        },
        include: { supplier: true, items: true },
      });

      await tx.outboxEvent.create({
        data: {
          eventType: 'procurement.po.created',
          eventVersion: '1.0',
          tenantId: user.tenantId,
          branchId: dto.branchId,
          correlationId,
          payload: { poId: po.id, poNumber: po.poNumber, totalEstimatedEtb },
        },
      });

      return {
        ...po,
        totalEstimatedEtb: Number(po.totalEstimatedEtb),
        amountPaidEtb: Number(po.amountPaidEtb),
        balanceDueEtb: Number(po.balanceDueEtb),
        items: po.items.map((i) => ({ ...i, unitCostEtb: Number(i.unitCostEtb) })),
      };
    });
  }

  async recordPoPayment(
    user: AuthenticatedJwtUser,
    poId: string,
    dto: RecordSupplierPaymentDto,
    correlationId: string,
  ) {
    return this.prisma.withTenantRls(user.tenantId, async (tx) => {
      const po = await tx.purchaseOrder.findFirst({
        where: { id: poId, tenantId: user.tenantId },
      });
      if (!po) throw new NotFoundException('Purchase Order not found');
      this.assertBranchAccess(user, po.branchId);

      const currentDue = Number(po.balanceDueEtb);
      if (dto.amountEtb > currentDue + 0.01) {
        throw new BadRequestException(`Payment ${dto.amountEtb} ETB exceeds remaining balance due (${currentDue} ETB)`);
      }

      const nextPaid = Number((Number(po.amountPaidEtb) + dto.amountEtb).toFixed(2));
      const nextDue = Math.max(0, Number((currentDue - dto.amountEtb).toFixed(2)));
      const nextStatus = nextDue <= 0 ? 'PAID' : 'PARTIAL';

      const payment = await tx.supplierPayment.create({
        data: {
          tenantId: user.tenantId,
          purchaseOrderId: po.id,
          amountEtb: dto.amountEtb,
          paymentMethod: dto.paymentMethod,
          reference: dto.reference?.trim() || null,
          paidBy: user.sub,
        },
      });

      const updatedPo = await tx.purchaseOrder.update({
        where: { id: po.id },
        data: {
          amountPaidEtb: nextPaid,
          balanceDueEtb: nextDue,
          paymentStatus: nextStatus,
        },
      });

      await tx.outboxEvent.create({
        data: {
          eventType: 'procurement.supplier_payment.recorded',
          eventVersion: '1.0',
          tenantId: user.tenantId,
          branchId: po.branchId,
          correlationId,
          payload: { poId: po.id, poNumber: po.poNumber, amountEtb: dto.amountEtb, balanceDueEtb: nextDue },
        },
      });

      return {
        payment: { ...payment, amountEtb: Number(payment.amountEtb) },
        purchaseOrder: {
          ...updatedPo,
          totalEstimatedEtb: Number(updatedPo.totalEstimatedEtb),
          amountPaidEtb: Number(updatedPo.amountPaidEtb),
          balanceDueEtb: Number(updatedPo.balanceDueEtb),
        },
      };
    });
  }

  async markPoSent(user: AuthenticatedJwtUser, poId: string) {
    return this.prisma.withTenantRls(user.tenantId, async (tx) => {
      const po = await tx.purchaseOrder.findFirst({
        where: { id: poId, tenantId: user.tenantId },
      });
      if (!po) throw new NotFoundException('Purchase Order not found');
      this.assertBranchAccess(user, po.branchId);
      if (po.status !== 'DRAFT') {
        throw new BadRequestException(`Cannot send PO in ${po.status} status`);
      }
      return tx.purchaseOrder.update({
        where: { id: po.id },
        data: { status: 'SENT' },
      });
    });
  }

  async listGrns(user: AuthenticatedJwtUser, branchId?: string) {
    if (branchId) this.assertBranchAccess(user, branchId);
    return this.prisma.withTenantRls(user.tenantId, async (tx) => {
      const grns = await tx.goodsReceipt.findMany({
        where: {
          tenantId: user.tenantId,
          ...(branchId
            ? { branchId }
            : !user.hasAllBranchAccess
              ? { branchId: { in: user.allowedBranchIds } }
              : {}),
        },
        include: { supplier: true, items: true, purchaseOrder: true },
        orderBy: { receivedAt: 'desc' },
      });

      return grns.map((g) => ({
        ...g,
        totalCostEtb: Number(g.totalCostEtb),
        items: g.items.map((i) => ({ ...i, unitCostEtb: Number(i.unitCostEtb) })),
      }));
    });
  }

  async receiveGoods(
    user: AuthenticatedJwtUser,
    dto: CreateGrnDto,
    authHeader: string,
    idempotencyKey: string,
    correlationId: string,
  ) {
    this.assertBranchAccess(user, dto.branchId);

    // 1. Idempotency & Pre-validation in Procurement DB
    const existingGrn = await this.prisma.withTenantRls(user.tenantId, async (tx) => {
      return tx.goodsReceipt.findFirst({
        where: { tenantId: user.tenantId, idempotencyKey },
        include: { items: true, supplier: true },
      });
    });
    if (existingGrn) {
      return {
        ...existingGrn,
        totalCostEtb: Number(existingGrn.totalCostEtb),
        idempotentReplay: true,
      };
    }

    await this.prisma.withTenantRls(user.tenantId, async (tx) => {
      const supplier = await tx.supplier.findFirst({
        where: { id: dto.supplierId, tenantId: user.tenantId },
      });
      if (!supplier) throw new NotFoundException('Supplier not found');

      if (dto.purchaseOrderId) {
        const po = await tx.purchaseOrder.findFirst({
          where: { id: dto.purchaseOrderId, tenantId: user.tenantId, branchId: dto.branchId },
        });
        if (!po) throw new NotFoundException('Linked Purchase Order not found in this branch');
        if (po.status === 'CANCELLED') {
          throw new BadRequestException('Cannot receive goods against a cancelled PO');
        }
      }
    });

    const grnNumber = `GRN-${new Date().getFullYear()}-${randomUUID().slice(0, 6).toUpperCase()}`;

    // 2. Call Inventory Service atomically BEFORE committing GRN (prevents unstocked GRNs)
    const inventoryUrl = this.config.get<string>('INVENTORY_SERVICE_URL', 'http://localhost:3004');
    let createdBatches: Array<{ id: string; medicineId: string; batchNumber: string }> = [];

    try {
      const response = await fetch(`${inventoryUrl}/api/v1/inventory/batches/receive-bulk`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: authHeader,
          'x-correlation-id': correlationId,
        },
        signal: AbortSignal.timeout(5000),
        body: JSON.stringify({
          branchId: dto.branchId,
          supplierId: dto.supplierId,
          referenceType: 'GRN',
          referenceId: grnNumber,
          notes: dto.notes || `GRN ${grnNumber} (Inv: ${dto.supplierInvoiceNumber || 'N/A'})`,
          items: dto.items.map((item) => ({
            medicineId: item.medicineId,
            batchNumber: item.batchNumber,
            manufacturingDate: item.manufacturingDate,
            expiryDate: item.expiryDate,
            quantity: item.quantityReceived,
            purchasePriceEtb: item.unitCostEtb,
          })),
        }),
      });

      if (!response.ok) {
        const errBody = await response.text();
        throw new BadRequestException(`Inventory rejected GRN stock receipt: ${errBody}`);
      }
      const parsed = (await response.json()) as {
        batches: Array<{ id: string; medicineId: string; batchNumber: string }>;
      };
      createdBatches = parsed.batches;
    } catch (err) {
      if (err instanceof BadRequestException) throw err;
      throw new ServiceUnavailableException(
        'Inventory Service temporarily unavailable; GRN not posted so stock stays consistent.',
      );
    }

    const totalCostEtb = dto.items.reduce(
      (sum, i) => sum + i.quantityReceived * i.unitCostEtb,
      0,
    );

    // 3. Commit GRN + update PO received counts + emit Outbox event
    return this.prisma.withTenantRls(user.tenantId, async (tx) => {
      const grn = await tx.goodsReceipt.create({
        data: {
          tenantId: user.tenantId,
          branchId: dto.branchId,
          supplierId: dto.supplierId,
          purchaseOrderId: dto.purchaseOrderId ?? null,
          grnNumber,
          idempotencyKey,
          supplierInvoiceNumber: dto.supplierInvoiceNumber?.trim() || null,
          totalCostEtb,
          notes: dto.notes?.trim() || null,
          receivedBy: user.sub,
          items: {
            create: dto.items.map((item, idx) => ({
              tenantId: user.tenantId,
              medicineId: item.medicineId,
              batchNumber: item.batchNumber.trim(),
              manufacturingDate: item.manufacturingDate ? new Date(item.manufacturingDate) : null,
              expiryDate: new Date(item.expiryDate),
              quantityReceived: item.quantityReceived,
              unitCostEtb: item.unitCostEtb,
              inventoryBatchId: createdBatches[idx]?.id ?? null,
            })),
          },
        },
        include: { supplier: true, items: true },
      });

      if (dto.purchaseOrderId) {
        const poItems = await tx.purchaseOrderItem.findMany({
          where: { purchaseOrderId: dto.purchaseOrderId },
        });
        for (const received of dto.items) {
          const matching = poItems.find((p) => p.medicineId === received.medicineId);
          if (matching) {
            await tx.purchaseOrderItem.update({
              where: { id: matching.id },
              data: { quantityReceived: { increment: received.quantityReceived } },
            });
          }
        }
        const refreshed = await tx.purchaseOrderItem.findMany({
          where: { purchaseOrderId: dto.purchaseOrderId },
        });
        const allReceived = refreshed.every((i) => i.quantityReceived >= i.quantityOrdered);
        await tx.purchaseOrder.update({
          where: { id: dto.purchaseOrderId },
          data: { status: allReceived ? 'RECEIVED' : 'PARTIALLY_RECEIVED' },
        });
      }

      await tx.outboxEvent.create({
        data: {
          eventType: 'procurement.grn.posted',
          eventVersion: '1.0',
          tenantId: user.tenantId,
          branchId: dto.branchId,
          correlationId,
          payload: {
            grnId: grn.id,
            grnNumber: grn.grnNumber,
            purchaseOrderId: dto.purchaseOrderId ?? null,
            totalCostEtb,
          },
        },
      });

      return {
        ...grn,
        totalCostEtb: Number(grn.totalCostEtb),
        items: grn.items.map((i) => ({ ...i, unitCostEtb: Number(i.unitCostEtb) })),
      };
    });
  }
}
