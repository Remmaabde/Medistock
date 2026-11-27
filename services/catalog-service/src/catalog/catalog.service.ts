import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../../generated/prisma';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateCategoryDto,
  CreateMedicineDto,
  QueryMedicinesDto,
  UpdateMedicineDto,
} from './dto/catalog.dto';

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async listCategories(tenantId: string) {
    return this.prisma.withTenantRls(tenantId, async (tx) => {
      return tx.medicineCategory.findMany({
        orderBy: [{ tenantId: 'asc' }, { name: 'asc' }],
      });
    });
  }

  async createCategory(tenantId: string, dto: CreateCategoryDto) {
    const code = dto.code.trim().toUpperCase();
    return this.prisma.withTenantRls(tenantId, async (tx) => {
      const existing = await tx.medicineCategory.findFirst({
        where: { tenantId, code },
      });
      if (existing) {
        throw new ConflictException(`Category code ${code} already exists`);
      }

      return tx.medicineCategory.create({
        data: {
          tenantId,
          code,
          name: dto.name.trim(),
          description: dto.description?.trim() || null,
        },
      });
    });
  }

  async listMedicines(tenantId: string, query: QueryMedicinesDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;
    const q = query.q?.trim();

    const where: Prisma.MedicineWhereInput = {
      isActive: true,
      ...(query.prescriptionClass ? { prescriptionClass: query.prescriptionClass } : {}),
      ...(query.storageCondition ? { storageCondition: query.storageCondition } : {}),
      ...(q
        ? {
            OR: [
              { genericName: { contains: q, mode: 'insensitive' } },
              { brandName: { contains: q, mode: 'insensitive' } },
              { barcode: { contains: q, mode: 'insensitive' } },
              { sku: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    return this.prisma.withTenantRls(tenantId, async (tx) => {
      const [items, total] = await Promise.all([
        tx.medicine.findMany({
          where,
          include: { category: true },
          orderBy: [{ tenantId: 'desc' }, { genericName: 'asc' }],
          skip,
          take: limit,
        }),
        tx.medicine.count({ where }),
      ]);

      return {
        data: items.map((m) => ({
          ...m,
          sellingPriceEtb: Number(m.sellingPriceEtb),
          boxPriceEtb: m.boxPriceEtb ? Number(m.boxPriceEtb) : null,
          stripPriceEtb: m.stripPriceEtb ? Number(m.stripPriceEtb) : null,
          unitPriceEtb: m.unitPriceEtb ? Number(m.unitPriceEtb) : Number(m.sellingPriceEtb),
          scope: m.tenantId ? 'ORGANIZATION' : 'GLOBAL_BASELINE',
        })),
        meta: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
      };
    });
  }

  async findByBarcode(tenantId: string, barcode: string) {
    return this.prisma.withTenantRls(tenantId, async (tx) => {
      // Prefer tenant-specific override if both tenant and global barcode exist
      const item = await tx.medicine.findFirst({
        where: { barcode: barcode.trim(), isActive: true },
        include: { category: true },
        orderBy: { tenantId: 'desc' },
      });
      if (!item) {
        throw new NotFoundException(`No medicine found for barcode ${barcode}`);
      }
      return {
        ...item,
        sellingPriceEtb: Number(item.sellingPriceEtb),
        boxPriceEtb: item.boxPriceEtb ? Number(item.boxPriceEtb) : null,
        stripPriceEtb: item.stripPriceEtb ? Number(item.stripPriceEtb) : null,
        unitPriceEtb: item.unitPriceEtb ? Number(item.unitPriceEtb) : Number(item.sellingPriceEtb),
        scope: item.tenantId ? 'ORGANIZATION' : 'GLOBAL_BASELINE',
      };
    });
  }

  async getMedicine(tenantId: string, id: string) {
    return this.prisma.withTenantRls(tenantId, async (tx) => {
      const item = await tx.medicine.findFirst({
        where: { id },
        include: { category: true },
      });
      if (!item) throw new NotFoundException('Medicine not found');
      return {
        ...item,
        sellingPriceEtb: Number(item.sellingPriceEtb),
        boxPriceEtb: item.boxPriceEtb ? Number(item.boxPriceEtb) : null,
        stripPriceEtb: item.stripPriceEtb ? Number(item.stripPriceEtb) : null,
        unitPriceEtb: item.unitPriceEtb ? Number(item.unitPriceEtb) : Number(item.sellingPriceEtb),
        scope: item.tenantId ? 'ORGANIZATION' : 'GLOBAL_BASELINE',
      };
    });
  }

  async createMedicine(tenantId: string, dto: CreateMedicineDto, correlationId: string) {
    const barcode = dto.barcode?.trim() || null;

    return this.prisma.withTenantRls(tenantId, async (tx) => {
      if (barcode) {
        const dup = await tx.medicine.findFirst({
          where: { tenantId, barcode },
        });
        if (dup) {
          throw new ConflictException(`Barcode ${barcode} already exists in your catalog`);
        }
      }

      const created = await tx.medicine.create({
        data: {
          tenantId,
          categoryId: dto.categoryId ?? null,
          sku: dto.sku?.trim() || null,
          genericName: dto.genericName.trim(),
          brandName: dto.brandName?.trim() || null,
          strength: dto.strength.trim(),
          dosageForm: dto.dosageForm,
          manufacturer: dto.manufacturer?.trim() || null,
          barcode,
          prescriptionClass: dto.prescriptionClass ?? 'PRESCRIPTION_ONLY',
          isControlledSubstance: dto.isControlledSubstance ?? (dto.scheduleClass === 'NARCOTIC' || dto.scheduleClass === 'PSYCHOTROPIC' || dto.prescriptionClass === 'CONTROLLED_NARCOTIC' || dto.prescriptionClass === 'PSYCHOTROPIC'),
          scheduleClass: dto.scheduleClass ?? (dto.prescriptionClass === 'CONTROLLED_NARCOTIC' ? 'NARCOTIC' : dto.prescriptionClass === 'PSYCHOTROPIC' ? 'PSYCHOTROPIC' : 'NONE'),
          storageCondition: dto.storageCondition ?? 'ROOM_TEMP_15_25',
          efdaRegistrationRef: dto.efdaRegistrationRef?.trim() || null,
          baseUnit: dto.baseUnit?.trim() || 'Tablet',
          packUnit: dto.packUnit?.trim() || null,
          unitsPerPack: dto.unitsPerPack ?? (dto.stripsPerBox ?? 1) * (dto.unitsPerStrip ?? 1),
          stripsPerBox: dto.stripsPerBox ?? 1,
          unitsPerStrip: dto.unitsPerStrip ?? 1,
          allowLooseDispensing: dto.allowLooseDispensing ?? true,
          boxPriceEtb: dto.boxPriceEtb ?? null,
          stripPriceEtb: dto.stripPriceEtb ?? null,
          unitPriceEtb: dto.unitPriceEtb ?? dto.sellingPriceEtb,
          sellingPriceEtb: dto.sellingPriceEtb,
          taxCode: dto.taxCode?.trim() || 'EXEMPT_0',
          reorderLevel: dto.reorderLevel ?? 10,
        },
        include: { category: true },
      });

      await tx.outboxEvent.create({
        data: {
          eventType: 'catalog.medicine.created',
          eventVersion: '1.0',
          tenantId,
          correlationId,
          payload: {
            medicineId: created.id,
            genericName: created.genericName,
            barcode: created.barcode,
            taxCode: created.taxCode,
          },
        },
      });

      return {
        ...created,
        sellingPriceEtb: Number(created.sellingPriceEtb),
        boxPriceEtb: created.boxPriceEtb ? Number(created.boxPriceEtb) : null,
        stripPriceEtb: created.stripPriceEtb ? Number(created.stripPriceEtb) : null,
        unitPriceEtb: created.unitPriceEtb ? Number(created.unitPriceEtb) : Number(created.sellingPriceEtb),
        scope: 'ORGANIZATION',
      };
    });
  }


  async findAlternatives(tenantId: string, medicineId: string) {
    return this.prisma.withTenantRls(tenantId, async (tx) => {
      const target = await tx.medicine.findFirst({ where: { id: medicineId } });
      if (!target) throw new NotFoundException('Medicine not found');

      const alts = await tx.medicine.findMany({
        where: {
          id: { not: target.id },
          isActive: true,
          genericName: { equals: target.genericName, mode: 'insensitive' },
          strength: { equals: target.strength, mode: 'insensitive' },
          dosageForm: target.dosageForm,
        },
        orderBy: { sellingPriceEtb: 'asc' },
      });

      return alts.map((m) => ({
        ...m,
        sellingPriceEtb: Number(m.sellingPriceEtb),
        boxPriceEtb: m.boxPriceEtb ? Number(m.boxPriceEtb) : null,
        stripPriceEtb: m.stripPriceEtb ? Number(m.stripPriceEtb) : null,
        unitPriceEtb: m.unitPriceEtb ? Number(m.unitPriceEtb) : Number(m.sellingPriceEtb),
      }));
    });
  }

  async checkInteractions(ingredients: string[]) {
    const clean = ingredients.map((i) => i.trim().toLowerCase()).filter(Boolean);
    if (clean.length < 2) return [];
    const rules = await this.prisma.drugInteraction.findMany();
    return rules.filter((rule) => {
      const a = rule.ingredientA.toLowerCase();
      const b = rule.ingredientB.toLowerCase();
      return clean.some((x) => x.includes(a)) && clean.some((y) => y.includes(b));
    });
  }

  async updateMedicine(tenantId: string, id: string, dto: UpdateMedicineDto) {
    return this.prisma.withTenantRls(tenantId, async (tx) => {
      const existing = await tx.medicine.findFirst({
        where: { id, tenantId },
      });
      if (!existing) {
        throw new NotFoundException('Organization medicine not found (global items cannot be edited directly)');
      }

      const updated = await tx.medicine.update({
        where: { id: existing.id },
        data: {
          brandName: dto.brandName?.trim(),
          sellingPriceEtb: dto.sellingPriceEtb,
          taxCode: dto.taxCode?.trim(),
          reorderLevel: dto.reorderLevel,
          isActive: dto.isActive,
        },
      });

      return {
        ...updated,
        sellingPriceEtb: Number(updated.sellingPriceEtb),
        scope: 'ORGANIZATION',
      };
    });
  }
}
