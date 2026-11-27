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
import { createServiceLogger } from '@medistock/observability';
import { PrismaService } from '../prisma/prisma.service';
import { AuthenticatedJwtUser } from '../auth/jwt-auth.guard';
import { CheckoutDto, CreateReturnDto } from './dto/sales.dto';

interface CatalogMedicineResponse {
  id: string;
  genericName: string;
  brandName?: string | null;
  strength: string;
  prescriptionClass: string;
  isControlledSubstance?: boolean;
  scheduleClass?: string;
  sellingPriceEtb: number;
  stripsPerBox?: number;
  unitsPerStrip?: number;
  allowLooseDispensing?: boolean;
  boxPriceEtb?: number | null;
  stripPriceEtb?: number | null;
  unitPriceEtb?: number | null;
  taxCode: string;
}

interface TaxConfigResponse {
  code: string;
  ratePercent: string | number;
}

interface InventoryReserveResponse {
  reservationRef: string;
  allocations: Array<{
    batchId: string;
    batchNumber: string;
    expiryDate: string;
    medicineId: string;
    quantity: number;
  }>;
}

@Injectable()
export class SalesService {
  private readonly logger = createServiceLogger('sales-service');

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  private assertBranchAccess(user: AuthenticatedJwtUser, branchId: string) {
    if (!user.hasAllBranchAccess && !user.allowedBranchIds.includes(branchId)) {
      throw new ForbiddenException('You are not authorized for this branch');
    }
  }

  async listSales(user: AuthenticatedJwtUser, branchId?: string) {
    if (branchId) this.assertBranchAccess(user, branchId);
    return this.prisma.withTenantRls(user.tenantId, async (tx) => {
      const orders = await tx.salesOrder.findMany({
        where: {
          tenantId: user.tenantId,
          ...(branchId
            ? { branchId }
            : !user.hasAllBranchAccess
              ? { branchId: { in: user.allowedBranchIds } }
              : {}),
        },
        include: {
          items: { include: { batchAllocations: true } },
          returns: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });

      return orders.map((o) => ({
        ...o,
        subtotalEtb: Number(o.subtotalEtb),
        discountEtb: Number(o.discountEtb),
        taxEtb: Number(o.taxEtb),
        totalEtb: Number(o.totalEtb),
        amountTendered: o.amountTendered ? Number(o.amountTendered) : null,
        changeEtb: Number(o.changeEtb),
        items: o.items.map((i) => ({
          ...i,
          taxRatePercent: Number(i.taxRatePercent),
          unitPriceEtb: Number(i.unitPriceEtb),
          lineTaxEtb: Number(i.lineTaxEtb),
          lineTotalEtb: Number(i.lineTotalEtb),
        })),
      }));
    });
  }

  async getSale(user: AuthenticatedJwtUser, id: string) {
    return this.prisma.withTenantRls(user.tenantId, async (tx) => {
      const order = await tx.salesOrder.findFirst({
        where: { id, tenantId: user.tenantId },
        include: {
          items: { include: { batchAllocations: true } },
          returns: { include: { items: true } },
        },
      });
      if (!order) throw new NotFoundException('Sale receipt not found');
      this.assertBranchAccess(user, order.branchId);
      return {
        ...order,
        subtotalEtb: Number(order.subtotalEtb),
        discountEtb: Number(order.discountEtb),
        taxEtb: Number(order.taxEtb),
        totalEtb: Number(order.totalEtb),
        changeEtb: Number(order.changeEtb),
      };
    });
  }

  /**
   * POS Checkout Saga:
   * 1. Idempotency check
   * 2. Authoritative price + tax lookup from Catalog & Tenant services
   * 3. FEFO batch reservation in Inventory Service (row-locked)
   * 4. Local ACID commit + OutboxEvent (compensating release if commit fails)
   * 5. Reservation commit in Inventory Service
   */
  async checkout(
    user: AuthenticatedJwtUser,
    dto: CheckoutDto,
    authHeader: string,
    idempotencyKey: string,
    correlationId: string,
  ) {
    this.assertBranchAccess(user, dto.branchId);

    // 1. Idempotent replay protection
    const existing = await this.prisma.withTenantRls(user.tenantId, async (tx) =>
      tx.salesOrder.findFirst({
        where: { tenantId: user.tenantId, idempotencyKey },
        include: { items: { include: { batchAllocations: true } } },
      }),
    );
    if (existing) {
      return {
        ...existing,
        subtotalEtb: Number(existing.subtotalEtb),
        discountEtb: Number(existing.discountEtb),
        taxEtb: Number(existing.taxEtb),
        totalEtb: Number(existing.totalEtb),
        changeEtb: Number(existing.changeEtb),
        idempotentReplay: true,
      };
    }

    // 2. Fetch authoritative medicine catalog & tenant tax rates
    const catalogUrl = this.config.get<string>('CATALOG_SERVICE_URL', 'http://localhost:3003');
    const tenantUrl = this.config.get<string>('TENANT_SERVICE_URL', 'http://localhost:3002');
    const inventoryUrl = this.config.get<string>('INVENTORY_SERVICE_URL', 'http://localhost:3004');

    let taxMap = new Map<string, number>();
    let fiscalPrinterUrl: string | null = null;
    let orgTin: string | null = null;
    try {
      const orgRes = await fetch(`${tenantUrl}/api/v1/tenants/organizations/current`, {
        headers: { Authorization: authHeader, 'x-correlation-id': correlationId },
        signal: AbortSignal.timeout(3000),
      });
      if (orgRes.ok) {
        const orgData = (await orgRes.json()) as { fiscalPrinterUrl?: string | null; tinNumber?: string | null };
        fiscalPrinterUrl = orgData.fiscalPrinterUrl || null;
        orgTin = orgData.tinNumber || null;
      }
    } catch { /* ignore */ }
    try {
      const taxRes = await fetch(`${tenantUrl}/api/v1/tenants/tax-configs`, {
        headers: { Authorization: authHeader, 'x-correlation-id': correlationId },
        signal: AbortSignal.timeout(5000),
      });
      if (taxRes.ok) {
        const configs = (await taxRes.json()) as TaxConfigResponse[];
        taxMap = new Map(configs.map((c) => [c.code, Number(c.ratePercent)]));
      }
    } catch {
      this.logger.warn('Tax config fetch timed out; falling back to 0% where unspecified', {
        tenantId: user.tenantId,
        correlationId,
      });
    }

    const lineCatalogData: Array<{
      medicineId: string;
      quantity: number;
      unitType: 'BOX' | 'STRIP' | 'UNIT';
      conversionFactor: number;
      baseQuantity: number;
      unitPriceEtb: number;
      med: CatalogMedicineResponse;
      taxRatePercent: number;
    }> = [];

    for (const item of dto.items) {
      let med: CatalogMedicineResponse;
      try {
        const medRes = await fetch(`${catalogUrl}/api/v1/catalog/medicines/${item.medicineId}`, {
          headers: { Authorization: authHeader, 'x-correlation-id': correlationId },
          signal: AbortSignal.timeout(5000),
        });
        if (!medRes.ok) {
          throw new BadRequestException(`Medicine ${item.medicineId} not found in catalog`);
        }
        med = (await medRes.json()) as CatalogMedicineResponse;
      } catch (err) {
        if (err instanceof BadRequestException) throw err;
        throw new ServiceUnavailableException('Catalog Service unavailable during checkout');
      }

      const isControlled =
        med.isControlledSubstance === true ||
        med.scheduleClass === 'NARCOTIC' ||
        med.scheduleClass === 'PSYCHOTROPIC' ||
        med.prescriptionClass === 'CONTROLLED_NARCOTIC' ||
        med.prescriptionClass === 'PSYCHOTROPIC';

      if (isControlled) {
        const missing: string[] = [];
        if (!dto.customerName?.trim()) missing.push('patientName');
        if (!dto.customerPhone?.trim() && !dto.patientNationalId?.trim()) {
          missing.push('patientPhone or National ID');
        }
        if (!dto.prescriberName?.trim()) missing.push('prescriberName');
        if (!dto.prescriberLicense?.trim()) missing.push('prescriberLicense');
        if (!dto.prescriptionRef?.trim()) missing.push('prescriptionRef');

        if (missing.length > 0) {
          throw new BadRequestException(
            `EFDA Controlled Drug Compliance: ${med.genericName} requires ${missing.join(', ')}`,
          );
        }
      }

      const unitType = item.unitType ?? 'UNIT';
      const stripsPerBox = med.stripsPerBox ?? 1;
      const unitsPerStrip = med.unitsPerStrip ?? 1;
      if (unitType === 'UNIT' && med.allowLooseDispensing === false && unitsPerStrip > 1) {
        throw new BadRequestException(
          `Loose unit dispensing is disabled for ${med.genericName}; dispense by STRIP or BOX.`,
        );
      }

      const conversionFactor =
        unitType === 'BOX' ? stripsPerBox * unitsPerStrip : unitType === 'STRIP' ? unitsPerStrip : 1;
      const baseQuantity = item.quantity * conversionFactor;
      const unitPriceEtb =
        unitType === 'BOX'
          ? Number(med.boxPriceEtb ?? Number(med.sellingPriceEtb) * conversionFactor)
          : unitType === 'STRIP'
            ? Number(med.stripPriceEtb ?? Number(med.sellingPriceEtb) * unitsPerStrip)
            : Number(med.unitPriceEtb ?? med.sellingPriceEtb);

      const taxRatePercent = taxMap.get(med.taxCode) ?? 0;
      lineCatalogData.push({
        medicineId: item.medicineId,
        quantity: item.quantity,
        unitType,
        conversionFactor,
        baseQuantity,
        unitPriceEtb,
        med,
        taxRatePercent,
      });
    }

    // Calculate authoritative ETB totals
    const subtotalEtb = lineCatalogData.reduce(
      (sum, l) => sum + l.unitPriceEtb * l.quantity,
      0,
    );
    const discountEtb = dto.discountEtb ?? 0;
    if (discountEtb > subtotalEtb) {
      throw new BadRequestException('Discount cannot exceed subtotal');
    }

    const taxEtb = lineCatalogData.reduce((sum, l) => {
      const lineSub = l.unitPriceEtb * l.quantity;
      return sum + Number(((lineSub * l.taxRatePercent) / 100).toFixed(2));
    }, 0);
    const totalEtb = Number((subtotalEtb - discountEtb + taxEtb).toFixed(2));

    const isInsuranceOrCredit =
      dto.paymentMethod === 'CBHI' || dto.paymentMethod === 'CORPORATE_CREDIT';

    let insurerAmountEtb = 0;
    let patientCopayEtb = totalEtb;
    let coveragePercent: number | null = null;
    let claimStatus = 'NOT_APPLICABLE';

    if (isInsuranceOrCredit) {
      if (!dto.payerOrgName?.trim() || !dto.memberInsuranceId?.trim()) {
        throw new BadRequestException(
          'payerOrgName and memberInsuranceId are required for CBHI / Corporate Credit sales',
        );
      }
      coveragePercent = dto.coveragePercent ?? 80;
      insurerAmountEtb = Number(((totalEtb * coveragePercent) / 100).toFixed(2));
      patientCopayEtb = Number((totalEtb - insurerAmountEtb).toFixed(2));
      claimStatus = 'UNPAID';
    }

    const effectiveCopayMethod = isInsuranceOrCredit
      ? dto.copayPaymentMethod ?? 'CASH'
      : dto.paymentMethod;

    let changeEtb = 0;
    if (effectiveCopayMethod === 'CASH' && dto.amountTendered !== undefined) {
      if (dto.amountTendered < patientCopayEtb) {
        throw new BadRequestException(
          `Amount tendered (${dto.amountTendered} ETB) is less than patient amount due (${patientCopayEtb} ETB)`,
        );
      }
      changeEtb = Number((dto.amountTendered - patientCopayEtb).toFixed(2));
    }

    if (dto.paymentIntentTxRef) {
      const intent = await this.prisma.withTenantRls(user.tenantId, async (tx) =>
        tx.paymentIntent.findFirst({ where: { txRef: dto.paymentIntentTxRef, tenantId: user.tenantId } }),
      );
      if (!intent || intent.status !== 'PAID') {
        throw new BadRequestException('Digital payment has not been verified as PAID yet');
      }
      if (Number(intent.amountEtb) < totalEtb) {
        throw new BadRequestException('Verified payment amount is less than sale total');
      }
    }

    // 3. Saga Step 1: Reserve FEFO stock in Inventory Service
    const saleId = randomUUID();
    let reservation: InventoryReserveResponse;
    try {
      const resv = await fetch(`${inventoryUrl}/api/v1/inventory/stock/reserve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: authHeader,
          'x-correlation-id': correlationId,
        },
        signal: AbortSignal.timeout(5000),
        body: JSON.stringify({
          branchId: dto.branchId,
          reservationRef: saleId,
          ttlSeconds: 300,
          items: lineCatalogData.map((l) => ({ medicineId: l.medicineId, quantity: l.baseQuantity })),
        }),
      });
      if (!resv.ok) {
        const body = await resv.json().catch(() => ({ message: 'Stock reservation failed' }));
        throw new ConflictException(body.message || 'Insufficient non-expired stock');
      }
      reservation = (await resv.json()) as InventoryReserveResponse;
    } catch (err) {
      if (err instanceof ConflictException) throw err;
      throw new ServiceUnavailableException('Inventory Service unavailable; sale aborted safely');
    }

    const receiptNumber = `RCP-${new Date().getFullYear()}-${saleId.slice(0, 8).toUpperCase()}`;
    // Optional ERCA/MoR Fiscal Printer Bridge Webhook (non-blocking if offline)
    let fiscalReceiptNumber: string | null = null;
    let fiscalBridgeStatus = 'NOT_CONFIGURED';
    if (fiscalPrinterUrl) {
      try {
        const fRes = await fetch(fiscalPrinterUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-correlation-id': correlationId },
          signal: AbortSignal.timeout(3000),
          body: JSON.stringify({
            receiptNumber,
            tinNumber: orgTin,
            subtotalEtb,
            taxEtb,
            totalEtb,
            paymentMethod: dto.paymentMethod,
            items: lineCatalogData.map((l) => ({
              name: l.med.genericName,
              qty: l.quantity,
              unitType: l.unitType,
              unitPriceEtb: l.unitPriceEtb,
              taxRatePercent: l.taxRatePercent,
            })),
          }),
        });
        if (fRes.ok) {
          const fJson = (await fRes.json()) as { fiscalReceiptNumber?: string; fsNumber?: string };
          fiscalReceiptNumber = fJson.fiscalReceiptNumber || fJson.fsNumber || null;
          fiscalBridgeStatus = 'FISCALIZED';
        } else {
          fiscalBridgeStatus = 'BRIDGE_ERROR';
        }
      } catch {
        fiscalBridgeStatus = 'BRIDGE_UNREACHABLE';
      }
    }

    

    // 4. Local ACID Commit (with compensating release if DB fails)
    let order;
    try {
      order = await this.prisma.withTenantRls(user.tenantId, async (tx) => {
        const createdOrder = await tx.salesOrder.create({
          data: {
            id: saleId,
            tenantId: user.tenantId,
            branchId: dto.branchId,
            receiptNumber,
            idempotencyKey,
            cashierId: user.sub,
            customerName: dto.customerName?.trim() || null,
            customerPhone: dto.customerPhone?.trim() || null,
            prescriptionRef: dto.prescriptionRef?.trim() || null,
            patientNationalId: dto.patientNationalId?.trim() || null,
            prescriberName: dto.prescriberName?.trim() || null,
            prescriberLicense: dto.prescriberLicense?.trim() || null,
            cashierEmail: user.email,
            payerOrgName: dto.payerOrgName?.trim() || null,
            memberInsuranceId: dto.memberInsuranceId?.trim() || null,
            coveragePercent,
            insurerAmountEtb,
            patientCopayEtb,
            copayPaymentMethod: isInsuranceOrCredit ? effectiveCopayMethod : null,
            claimStatus,
            fiscalReceiptNumber,
            fiscalBridgeStatus,
            subtotalEtb,
            discountEtb,
            taxEtb,
            totalEtb,
            paymentMethod: dto.paymentMethod,
            paymentReference: dto.paymentReference?.trim() || null,
            paymentIntentTxRef: dto.paymentIntentTxRef?.trim() || null,
            amountTendered: dto.amountTendered ?? null,
            changeEtb,
            status: 'COMPLETED',
          },
        });

        for (const line of lineCatalogData) {
          const unitPrice = line.unitPriceEtb;
          const lineSub = unitPrice * line.quantity;
          const lineTax = Number(((lineSub * line.taxRatePercent) / 100).toFixed(2));
          const lineTotal = Number((lineSub + lineTax).toFixed(2));

          const saleItem = await tx.saleItem.create({
            data: {
              tenantId: user.tenantId,
              salesOrderId: createdOrder.id,
              medicineId: line.medicineId,
              medicineName: line.med.brandName
                ? `${line.med.genericName} (${line.med.brandName})`
                : line.med.genericName,
              strength: line.med.strength,
              taxCode: line.med.taxCode,
              taxRatePercent: line.taxRatePercent,
              quantity: line.quantity,
              unitType: line.unitType,
              conversionFactor: line.conversionFactor,
              baseQuantityDeducted: line.baseQuantity,
              unitPriceEtb: unitPrice,
              lineTaxEtb: lineTax,
              lineTotalEtb: lineTotal,
              isControlledSubstance:
                line.med.isControlledSubstance === true ||
                line.med.scheduleClass === 'NARCOTIC' ||
                line.med.scheduleClass === 'PSYCHOTROPIC' ||
                line.med.prescriptionClass === 'CONTROLLED_NARCOTIC' ||
                line.med.prescriptionClass === 'PSYCHOTROPIC',
              scheduleClass:
                line.med.scheduleClass ??
                (line.med.prescriptionClass === 'CONTROLLED_NARCOTIC' ? 'NARCOTIC' : line.med.prescriptionClass === 'PSYCHOTROPIC' ? 'PSYCHOTROPIC' : 'NONE'),
            },
          });

          const allocs = reservation.allocations.filter(
            (a) => a.medicineId === line.medicineId,
          );
          for (const alloc of allocs) {
            await tx.saleBatchAllocation.create({
              data: {
                tenantId: user.tenantId,
                salesOrderId: createdOrder.id,
                saleItemId: saleItem.id,
                batchId: alloc.batchId,
                batchNumber: alloc.batchNumber,
                expiryDate: new Date(alloc.expiryDate),
                quantity: alloc.quantity,
              },
            });
          }
        }

        await tx.outboxEvent.create({
          data: {
            eventType: 'sales.order.completed',
            eventVersion: '1.0',
            tenantId: user.tenantId,
            branchId: dto.branchId,
            correlationId,
            payload: {
              salesOrderId: createdOrder.id,
              receiptNumber: createdOrder.receiptNumber,
              subtotalEtb,
              discountEtb,
              taxEtb,
              totalEtb: patientCopayEtb,
              insurerClaimEtb: insurerAmountEtb,
              paymentMethod: effectiveCopayMethod,
              customerName: dto.customerName?.trim() || null,
              customerPhone: dto.customerPhone?.trim() || null,
              itemCount: lineCatalogData.length,
            },
          },
        });

        if (dto.prescriptionRef?.trim()) {
          await tx.prescription.updateMany({
            where: { tenantId: user.tenantId, rxCode: dto.prescriptionRef.trim().toUpperCase(), status: 'PENDING' },
            data: { status: 'DISPENSED', dispensedSaleId: createdOrder.id },
          });
        }

        return tx.salesOrder.findUniqueOrThrow({
          where: { id: createdOrder.id },
          include: { items: { include: { batchAllocations: true } } },
        });
      });
    } catch (dbErr) {
      // Compensating Saga Action: release reserved FEFO stock!
      await fetch(`${inventoryUrl}/api/v1/inventory/stock/release`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: authHeader,
          'x-correlation-id': correlationId,
        },
        body: JSON.stringify({ branchId: dto.branchId, reservationRef: saleId }),
      }).catch(() => undefined);
      throw dbErr;
    }

    // 5. Saga Step 2: Commit FEFO reservation in Inventory
    await fetch(`${inventoryUrl}/api/v1/inventory/stock/commit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: authHeader,
        'x-correlation-id': correlationId,
      },
      signal: AbortSignal.timeout(5000),
      body: JSON.stringify({ branchId: dto.branchId, reservationRef: saleId }),
    }).catch(() => {
      this.logger.warn(
        `Async commit fallback needed for reservation ${saleId} (Outbox event recorded)`,
        { tenantId: user.tenantId, correlationId },
      );
    });

    return {
      ...order,
      subtotalEtb: Number(order.subtotalEtb),
      discountEtb: Number(order.discountEtb),
      taxEtb: Number(order.taxEtb),
      totalEtb: Number(order.totalEtb),
      changeEtb: Number(order.changeEtb),
      idempotentReplay: false,
    };
  }

  async processReturn(
    user: AuthenticatedJwtUser,
    saleId: string,
    dto: CreateReturnDto,
    authHeader: string,
    idempotencyKey: string,
    correlationId: string,
  ) {
    const order = await this.prisma.withTenantRls(user.tenantId, async (tx) =>
      tx.salesOrder.findFirst({
        where: { id: saleId, tenantId: user.tenantId },
        include: { items: true, returns: { include: { items: true } } },
      }),
    );
    if (!order) throw new NotFoundException('Original sale not found');
    this.assertBranchAccess(user, order.branchId);

    const inventoryUrl = this.config.get<string>('INVENTORY_SERVICE_URL', 'http://localhost:3004');
    const returnNumber = `RET-${new Date().getFullYear()}-${randomUUID().slice(0, 6).toUpperCase()}`;
    let refundTotalEtb = 0;

    const preparedLines = dto.items.map((line) => {
      const origItem = order.items.find((i) => i.id === line.saleItemId);
      if (!origItem) throw new BadRequestException(`Invalid saleItemId ${line.saleItemId}`);

      const alreadyReturned = order.returns
        .flatMap((r) => r.items)
        .filter((ri) => ri.saleItemId === origItem.id)
        .reduce((s, ri) => s + ri.quantityReturned, 0);

      if (line.quantityReturned > origItem.quantity - alreadyReturned) {
        throw new BadRequestException(
          `Cannot return ${line.quantityReturned} of ${origItem.medicineName}; max returnable is ${origItem.quantity - alreadyReturned}`,
        );
      }

      const unitRefund = Number(origItem.lineTotalEtb) / origItem.quantity;
      const lineRefund = Number((unitRefund * line.quantityReturned).toFixed(2));
      refundTotalEtb += lineRefund;
      return { ...line, medicineId: origItem.medicineId, refundAmountEtb: lineRefund };
    });

    for (const line of preparedLines) {
      const res = await fetch(`${inventoryUrl}/api/v1/inventory/stock/return-restock`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: authHeader,
          'x-correlation-id': correlationId,
        },
        signal: AbortSignal.timeout(5000),
        body: JSON.stringify({
          branchId: order.branchId,
          batchId: line.batchId,
          quantity: line.quantityReturned,
          condition: line.condition,
          referenceId: returnNumber,
          reason: dto.reason,
        }),
      });
      if (!res.ok) {
        throw new ServiceUnavailableException('Inventory restock failed during return');
      }
    }

    return this.prisma.withTenantRls(user.tenantId, async (tx) => {
      const ret = await tx.salesReturn.create({
        data: {
          tenantId: user.tenantId,
          branchId: order.branchId,
          salesOrderId: order.id,
          returnNumber,
          idempotencyKey,
          reason: dto.reason.trim(),
          refundMethod: dto.refundMethod,
          refundTotalEtb,
          processedBy: user.sub,
          items: {
            create: preparedLines.map((l) => ({
              tenantId: user.tenantId,
              saleItemId: l.saleItemId,
              batchId: l.batchId,
              medicineId: l.medicineId,
              quantityReturned: l.quantityReturned,
              condition: l.condition,
              refundAmountEtb: l.refundAmountEtb,
            })),
          },
        },
        include: { items: true },
      });

      await tx.salesOrder.update({
        where: { id: order.id },
        data: { status: 'PARTIALLY_RETURNED' },
      });

      await tx.outboxEvent.create({
        data: {
          eventType: 'sales.return.completed',
          eventVersion: '1.0',
          tenantId: user.tenantId,
          branchId: order.branchId,
          correlationId,
          payload: {
            salesReturnId: ret.id,
            salesOrderId: order.id,
            returnNumber: ret.returnNumber,
            refundTotalEtb,
          },
        },
      });

      return { ...ret, refundTotalEtb: Number(ret.refundTotalEtb) };
    });
  }
}
