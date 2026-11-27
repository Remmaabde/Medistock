import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuthenticatedJwtUser } from '../auth/jwt-auth.guard';
import {
  BootstrapOrganizationDto,
  CreateBranchDto,
  CreateTaxConfigDto,
  UpdateBranchDto,
  UpdateOrganizationDto,
} from './dto/tenant.dto';

@Injectable()
export class TenantsService {
  constructor(private readonly prisma: PrismaService) {}

  async bootstrapOrganization(
    user: AuthenticatedJwtUser,
    dto: BootstrapOrganizationDto,
    correlationId: string,
  ) {
    return this.prisma.withTenantRls(user.tenantId, async (tx) => {
      const existing = await tx.organization.findUnique({
        where: { id: user.tenantId },
      });
      if (existing) {
        throw new ConflictException('Organization already initialized for this tenant');
      }

      const organization = await tx.organization.create({
        data: {
          id: user.tenantId,
          name: dto.name.trim(),
          legalName: dto.legalName?.trim() || null,
          tinNumber: dto.tinNumber?.trim() || null,
          efdaLicenseNumber: dto.efdaLicenseNumber?.trim() || null,
          phone: dto.phone?.trim() || null,
          email: dto.email?.trim() || null,
          defaultLocale: dto.defaultLocale ?? 'en',
          calendarMode: dto.calendarMode ?? 'DUAL',
        },
      });

      const mainBranch = await tx.branch.create({
        data: {
          tenantId: user.tenantId,
          code: 'MAIN-01',
          name: dto.mainBranchName?.trim() || `${dto.name.trim()} - Main Branch`,
          city: dto.city?.trim() || 'Addis Ababa',
          subCity: dto.subCity?.trim() || null,
          isMainBranch: true,
        },
      });

      // Seed configurable Ethiopian tax presets (never hardcoded in POS logic)
      await tx.tenantTaxConfig.createMany({
        data: [
          {
            tenantId: user.tenantId,
            code: 'EXEMPT_0',
            name: 'Tax Exempt (0%)',
            ratePercent: 0,
            isDefault: true,
          },
          {
            tenantId: user.tenantId,
            code: 'VAT_15',
            name: 'Standard VAT (15%)',
            ratePercent: 15,
            isDefault: false,
          },
        ],
      });

      await tx.outboxEvent.create({
        data: {
          eventType: 'tenant.organization.bootstrapped',
          eventVersion: '1.0',
          tenantId: user.tenantId,
          correlationId,
          payload: {
            organizationId: organization.id,
            mainBranchId: mainBranch.id,
            name: organization.name,
          },
        },
      });

      return { organization, mainBranch };
    });
  }

  async getCurrentOrganization(tenantId: string) {
    return this.prisma.withTenantRls(tenantId, async (tx) => {
      const org = await tx.organization.findUnique({
        where: { id: tenantId },
        include: {
          branches: { orderBy: [{ isMainBranch: 'desc' }, { name: 'asc' }] },
          taxConfigs: { orderBy: { code: 'asc' } },
        },
      });
      if (!org) {
        throw new NotFoundException('Organization profile has not been initialized yet');
      }
      return org;
    });
  }

  async updateCurrentOrganization(tenantId: string, dto: UpdateOrganizationDto) {
    return this.prisma.withTenantRls(tenantId, async (tx) => {
      const existing = await tx.organization.findUnique({ where: { id: tenantId } });
      if (!existing) throw new NotFoundException('Organization not found');

      return tx.organization.update({
        where: { id: tenantId },
        data: {
          name: dto.name?.trim(),
          legalName: dto.legalName?.trim(),
          tinNumber: dto.tinNumber?.trim(),
          efdaLicenseNumber: dto.efdaLicenseNumber?.trim(),
          defaultLocale: dto.defaultLocale,
          calendarMode: dto.calendarMode,
          receiptFooterEn: dto.receiptFooterEn,
          receiptFooterAm: dto.receiptFooterAm,
          receiptPaperWidth: dto.receiptPaperWidth,
          fiscalPrinterUrl: dto.fiscalPrinterUrl?.trim(),
        },
      });
    });
  }

  async listBranches(user: AuthenticatedJwtUser) {
    return this.prisma.withTenantRls(user.tenantId, async (tx) => {
      return tx.branch.findMany({
        where: user.hasAllBranchAccess
          ? { tenantId: user.tenantId }
          : { tenantId: user.tenantId, id: { in: user.allowedBranchIds } },
        orderBy: [{ isMainBranch: 'desc' }, { name: 'asc' }],
      });
    });
  }

  async getBranch(user: AuthenticatedJwtUser, branchId: string) {
    return this.prisma.withTenantRls(user.tenantId, async (tx) => {
      const branch = await tx.branch.findFirst({
        where: { id: branchId, tenantId: user.tenantId },
      });
      if (!branch) {
        throw new NotFoundException('Branch not found');
      }
      if (!user.hasAllBranchAccess && !user.allowedBranchIds.includes(branch.id)) {
        throw new ForbiddenException('You are not authorized to access this branch');
      }
      return branch;
    });
  }

  async createBranch(user: AuthenticatedJwtUser, dto: CreateBranchDto, correlationId: string) {
    const code = dto.code.trim().toUpperCase();
    return this.prisma.withTenantRls(user.tenantId, async (tx) => {
      const duplicate = await tx.branch.findFirst({
        where: { tenantId: user.tenantId, code },
      });
      if (duplicate) {
        throw new ConflictException(`Branch code ${code} already exists in this organization`);
      }

      const branch = await tx.branch.create({
        data: {
          tenantId: user.tenantId,
          code,
          name: dto.name.trim(),
          city: dto.city?.trim() || null,
          subCity: dto.subCity?.trim() || null,
          woreda: dto.woreda?.trim() || null,
          phone: dto.phone?.trim() || null,
          efdaBranchLicense: dto.efdaBranchLicense?.trim() || null,
          isMainBranch: dto.isMainBranch ?? false,
        },
      });

      await tx.outboxEvent.create({
        data: {
          eventType: 'tenant.branch.created',
          eventVersion: '1.0',
          tenantId: user.tenantId,
          correlationId,
          payload: { branchId: branch.id, code: branch.code, name: branch.name },
        },
      });

      return branch;
    });
  }

  async updateBranch(user: AuthenticatedJwtUser, branchId: string, dto: UpdateBranchDto) {
    return this.prisma.withTenantRls(user.tenantId, async (tx) => {
      const branch = await tx.branch.findFirst({
        where: { id: branchId, tenantId: user.tenantId },
      });
      if (!branch) {
        throw new NotFoundException('Branch not found');
      }

      return tx.branch.update({
        where: { id: branch.id },
        data: {
          name: dto.name?.trim(),
          city: dto.city?.trim(),
          subCity: dto.subCity?.trim(),
          woreda: dto.woreda?.trim(),
          phone: dto.phone?.trim(),
          isActive: dto.isActive,
        },
      });
    });
  }

  async listTaxConfigs(tenantId: string) {
    return this.prisma.withTenantRls(tenantId, async (tx) => {
      return tx.tenantTaxConfig.findMany({
        where: { tenantId },
        orderBy: { code: 'asc' },
      });
    });
  }

  async createTaxConfig(tenantId: string, dto: CreateTaxConfigDto) {
    const code = dto.code.trim().toUpperCase();
    return this.prisma.withTenantRls(tenantId, async (tx) => {
      const dup = await tx.tenantTaxConfig.findFirst({
        where: { tenantId, code },
      });
      if (dup) {
        throw new ConflictException(`Tax code ${code} already exists`);
      }

      if (dto.isDefault) {
        await tx.tenantTaxConfig.updateMany({
          where: { tenantId, isDefault: true },
          data: { isDefault: false },
        });
      }

      return tx.tenantTaxConfig.create({
        data: {
          tenantId,
          code,
          name: dto.name.trim(),
          ratePercent: dto.ratePercent,
          isDefault: dto.isDefault ?? false,
        },
      });
    });
  }
}
