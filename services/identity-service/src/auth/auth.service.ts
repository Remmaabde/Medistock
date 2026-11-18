import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { PERMISSIONS, SystemRole } from '@medistock/contracts';
import { PrismaService } from '../prisma/prisma.service';
import {
  generateRefreshTokenSecret,
  hashOpaqueToken,
  hashPassword,
  verifyPassword,
} from './password.util';
import { LoginDto, RefreshTokenDto, RegisterOwnerDto, SwitchContextDto } from './dto/auth.dto';
import { AuthenticatedJwtPayload } from './auth.guard';

const ROLE_PERMISSIONS_MAP: Record<SystemRole, string[]> = {
  ORG_OWNER: Object.values(PERMISSIONS),
  BRANCH_MANAGER: [
    PERMISSIONS.BRANCH_READ,
    PERMISSIONS.USER_READ,
    PERMISSIONS.USER_INVITE,
    PERMISSIONS.CATALOG_READ,
    PERMISSIONS.CATALOG_WRITE,
    PERMISSIONS.INVENTORY_READ,
    PERMISSIONS.INVENTORY_ADJUST,
    PERMISSIONS.PROCUREMENT_READ,
    PERMISSIONS.PROCUREMENT_CREATE_PO,
    PERMISSIONS.PROCUREMENT_RECEIVE_GRN,
    PERMISSIONS.POS_SELL,
    PERMISSIONS.POS_RETURN,
    PERMISSIONS.POS_DISCOUNT,
    PERMISSIONS.REPORT_READ,
    PERMISSIONS.AUDIT_READ,
  ],
  PHARMACIST: [
    PERMISSIONS.BRANCH_READ,
    PERMISSIONS.CATALOG_READ,
    PERMISSIONS.CATALOG_WRITE,
    PERMISSIONS.INVENTORY_READ,
    PERMISSIONS.INVENTORY_ADJUST,
    PERMISSIONS.INVENTORY_RECALL,
    PERMISSIONS.PROCUREMENT_READ,
    PERMISSIONS.PROCUREMENT_RECEIVE_GRN,
    PERMISSIONS.POS_SELL,
    PERMISSIONS.POS_RETURN,
    PERMISSIONS.REPORT_READ,
  ],
  PHARMACY_TECHNICIAN: [
    PERMISSIONS.BRANCH_READ,
    PERMISSIONS.CATALOG_READ,
    PERMISSIONS.INVENTORY_READ,
    PERMISSIONS.PROCUREMENT_READ,
    PERMISSIONS.POS_SELL,
  ],
  CASHIER: [
    PERMISSIONS.BRANCH_READ,
    PERMISSIONS.CATALOG_READ,
    PERMISSIONS.POS_SELL,
    PERMISSIONS.POS_RETURN,
  ],
  ACCOUNTANT: [
    PERMISSIONS.BRANCH_READ,
    PERMISSIONS.PROCUREMENT_READ,
    PERMISSIONS.REPORT_READ,
    PERMISSIONS.AUDIT_READ,
  ],
};

function permissionsForRole(role: string): string[] {
  return ROLE_PERMISSIONS_MAP[role as SystemRole] ?? [];
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  async registerOwner(
    dto: RegisterOwnerDto,
    meta: { ipAddress?: string; userAgent?: string; correlationId: string },
  ) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException('An account with this email already exists');
    }

    const passwordHash = await hashPassword(dto.password);
    const tenantId = dto.tenantId ?? randomUUID();

    const user = await this.prisma.user.create({
      data: {
        email,
        phone: dto.phone?.trim() || null,
        fullName: dto.fullName.trim(),
        passwordHash,
      },
    });

    await this.prisma.withRlsContext({ tenantId, userId: user.id }, async (tx) => {
      await tx.tenantMembership.create({
        data: {
          tenantId,
          userId: user.id,
          role: 'ORG_OWNER',
          hasAllBranchAccess: true,
          allowedBranchIds: [],
          status: 'ACTIVE',
        },
      });

      await tx.authAuditLog.create({
        data: {
          tenantId,
          userId: user.id,
          action: 'OWNER_REGISTERED',
          ipAddress: meta.ipAddress ?? null,
          userAgent: meta.userAgent ?? null,
        },
      });

      await tx.outboxEvent.create({
        data: {
          eventType: 'identity.user.registered',
          eventVersion: '1.0',
          tenantId,
          correlationId: meta.correlationId,
          payload: {
            userId: user.id,
            email: user.email,
            role: 'ORG_OWNER',
          },
        },
      });
    });

    return this.issueSessionTokens({
      userId: user.id,
      email: user.email,
      fullName: user.fullName,
      tenantId,
      role: 'ORG_OWNER',
      hasAllBranchAccess: true,
      allowedBranchIds: [],
      activeBranchId: null,
      meta,
    });
  }

  async login(
    dto: LoginDto,
    meta: { ipAddress?: string; userAgent?: string; correlationId: string },
  ) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || !user.isActive) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const valid = await verifyPassword(dto.password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const memberships = await this.prisma.withRlsContext({ userId: user.id }, async (tx) => {
      return tx.tenantMembership.findMany({
        where: { userId: user.id, status: 'ACTIVE' },
        orderBy: { createdAt: 'asc' },
      });
    });

    if (memberships.length === 0) {
      throw new ForbiddenException('No active pharmacy organization membership found');
    }

    const selected = dto.tenantId
      ? memberships.find((m) => m.tenantId === dto.tenantId)
      : memberships[0];

    if (!selected) {
      throw new ForbiddenException('You do not have access to the requested organization');
    }

    const activeBranchId = selected.allowedBranchIds[0] ?? null;

    await this.prisma.withRlsContext(
      { tenantId: selected.tenantId, userId: user.id },
      async (tx) => {
        await tx.authAuditLog.create({
          data: {
            tenantId: selected.tenantId,
            userId: user.id,
            action: 'LOGIN_SUCCESS',
            ipAddress: meta.ipAddress ?? null,
            userAgent: meta.userAgent ?? null,
          },
        });
      },
    );

    const tokens = await this.issueSessionTokens({
      userId: user.id,
      email: user.email,
      fullName: user.fullName,
      tenantId: selected.tenantId,
      role: selected.role,
      hasAllBranchAccess: selected.hasAllBranchAccess,
      allowedBranchIds: selected.allowedBranchIds,
      activeBranchId,
      meta,
    });

    return {
      ...tokens,
      availableTenants: memberships.map((m) => ({
        tenantId: m.tenantId,
        role: m.role,
        hasAllBranchAccess: m.hasAllBranchAccess,
        allowedBranchIds: m.allowedBranchIds,
      })),
    };
  }

  async refresh(
    dto: RefreshTokenDto,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const tokenHash = hashOpaqueToken(dto.refreshToken);
    const existing = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!existing) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    // Reuse detection: if revoked token is replayed, revoke all tokens for safety
    if (existing.revokedAt) {
      await this.prisma.withRlsContext(
        { tenantId: existing.tenantId, userId: existing.userId },
        async (tx) => {
          await tx.refreshToken.updateMany({
            where: { tenantId: existing.tenantId, userId: existing.userId, revokedAt: null },
            data: { revokedAt: new Date() },
          });
          await tx.authAuditLog.create({
            data: {
              tenantId: existing.tenantId,
              userId: existing.userId,
              action: 'REFRESH_TOKEN_REUSE_DETECTED',
              ipAddress: meta.ipAddress ?? null,
              userAgent: meta.userAgent ?? null,
            },
          });
        },
      );
      throw new UnauthorizedException('Refresh token reuse detected. Please sign in again.');
    }

    if (existing.expiresAt < new Date() || !existing.user.isActive) {
      throw new UnauthorizedException('Refresh token expired');
    }

    const membership = await this.prisma.withRlsContext(
      { tenantId: existing.tenantId, userId: existing.userId },
      async (tx) => {
        return tx.tenantMembership.findUnique({
          where: {
            tenantId_userId: {
              tenantId: existing.tenantId,
              userId: existing.userId,
            },
          },
        });
      },
    );

    if (!membership || membership.status !== 'ACTIVE') {
      throw new ForbiddenException('Membership is no longer active');
    }

    const newRawRefresh = generateRefreshTokenSecret();
    const newHash = hashOpaqueToken(newRawRefresh);
    const days = Number(this.config.get('JWT_REFRESH_EXPIRES_DAYS', '30'));
    const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);

    await this.prisma.withRlsContext(
      { tenantId: existing.tenantId, userId: existing.userId },
      async (tx) => {
        const replacement = await tx.refreshToken.create({
          data: {
            tenantId: existing.tenantId,
            userId: existing.userId,
            tokenHash: newHash,
            expiresAt,
            ipAddress: meta.ipAddress ?? null,
            userAgent: meta.userAgent ?? null,
          },
        });
        await tx.refreshToken.update({
          where: { id: existing.id },
          data: { revokedAt: new Date(), replacedById: replacement.id },
        });
      },
    );

    const accessPayload: AuthenticatedJwtPayload = {
      sub: existing.user.id,
      email: existing.user.email,
      tenantId: membership.tenantId,
      role: membership.role,
      permissions: permissionsForRole(membership.role),
      hasAllBranchAccess: membership.hasAllBranchAccess,
      allowedBranchIds: membership.allowedBranchIds,
      activeBranchId: membership.allowedBranchIds[0] ?? null,
    };

    const accessToken = await this.jwtService.signAsync(accessPayload);

    return {
      accessToken,
      refreshToken: newRawRefresh,
      tokenType: 'Bearer',
      context: accessPayload,
    };
  }

  async switchContext(
    currentUser: AuthenticatedJwtPayload,
    dto: SwitchContextDto,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const membership = await this.prisma.withRlsContext(
      { tenantId: dto.tenantId, userId: currentUser.sub },
      async (tx) => {
        return tx.tenantMembership.findUnique({
          where: {
            tenantId_userId: {
              tenantId: dto.tenantId,
              userId: currentUser.sub,
            },
          },
        });
      },
    );

    if (!membership || membership.status !== 'ACTIVE') {
      throw new ForbiddenException('You do not belong to that organization');
    }

    if (
      dto.branchId &&
      !membership.hasAllBranchAccess &&
      !membership.allowedBranchIds.includes(dto.branchId)
    ) {
      throw new ForbiddenException('You are not authorized for the selected branch');
    }

    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: currentUser.sub },
    });

    return this.issueSessionTokens({
      userId: user.id,
      email: user.email,
      fullName: user.fullName,
      tenantId: membership.tenantId,
      role: membership.role,
      hasAllBranchAccess: membership.hasAllBranchAccess,
      allowedBranchIds: membership.allowedBranchIds,
      activeBranchId: dto.branchId ?? membership.allowedBranchIds[0] ?? null,
      meta,
    });
  }

  async logout(refreshToken: string) {
    const tokenHash = hashOpaqueToken(refreshToken);
    const existing = await this.prisma.refreshToken.findUnique({ where: { tokenHash } });
    if (!existing) return { loggedOut: true };

    await this.prisma.withRlsContext(
      { tenantId: existing.tenantId, userId: existing.userId },
      async (tx) => {
        await tx.refreshToken.updateMany({
          where: { id: existing.id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      },
    );
    return { loggedOut: true };
  }

  async getAuditLogs(tenantId: string, userId: string) {
    return this.prisma.withRlsContext({ tenantId, userId }, async (tx) => {
      return tx.authAuditLog.findMany({
        where: { tenantId },
        orderBy: { createdAt: 'desc' },
        take: 50,
      });
    });
  }

  private async issueSessionTokens(params: {
    userId: string;
    email: string;
    fullName: string;
    tenantId: string;
    role: string;
    hasAllBranchAccess: boolean;
    allowedBranchIds: string[];
    activeBranchId: string | null;
    meta: { ipAddress?: string; userAgent?: string };
  }) {
    const rawRefresh = generateRefreshTokenSecret();
    const tokenHash = hashOpaqueToken(rawRefresh);
    const days = Number(this.config.get('JWT_REFRESH_EXPIRES_DAYS', '30'));
    const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);

    await this.prisma.withRlsContext(
      { tenantId: params.tenantId, userId: params.userId },
      async (tx) => {
        await tx.refreshToken.create({
          data: {
            tenantId: params.tenantId,
            userId: params.userId,
            tokenHash,
            expiresAt,
            ipAddress: params.meta.ipAddress ?? null,
            userAgent: params.meta.userAgent ?? null,
          },
        });
      },
    );

    const payload: AuthenticatedJwtPayload = {
      sub: params.userId,
      email: params.email,
      tenantId: params.tenantId,
      role: params.role,
      permissions: permissionsForRole(params.role),
      hasAllBranchAccess: params.hasAllBranchAccess,
      allowedBranchIds: params.allowedBranchIds,
      activeBranchId: params.activeBranchId,
    };

    const accessToken = await this.jwtService.signAsync(payload);

    return {
      accessToken,
      refreshToken: rawRefresh,
      tokenType: 'Bearer',
      user: {
        id: params.userId,
        email: params.email,
        fullName: params.fullName,
      },
      context: payload,
    };
  }
}
