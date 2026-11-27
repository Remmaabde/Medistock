import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { PERMISSIONS, SystemRole } from '@medistock/contracts';
import { createServiceLogger } from '@medistock/observability';
import { PrismaService } from '../prisma/prisma.service';
import {
  generateRefreshTokenSecret,
  hashOpaqueToken,
  hashPassword,
  verifyPassword,
} from './password.util';
import {
  ChangePasswordDto,
  CreateEmployeeDto,
  ForgotPasswordDto,
  LoginDto,
  RefreshTokenDto,
  RegisterOwnerDto,
  ResetPasswordDto,
  ResendOtpDto,
  SwitchContextDto,
  UpdateEmployeeDto,
  VerifyOtpDto,
} from './dto/auth.dto';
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

function maskDestination(channel: 'EMAIL' | 'PHONE', value: string): string {
  if (channel === 'EMAIL') {
    const [local, domain] = value.split('@');
    if (!local || !domain) return value;
    return `${local.slice(0, 2)}***@${domain}`;
  }
  return `${value.slice(0, 6)}****${value.slice(-2)}`;
}

@Injectable()
export class AuthService {
  private readonly logger = createServiceLogger('identity-service');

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

    const channel = dto.otpChannel ?? 'EMAIL';
    const phone = dto.phone?.trim() || null;
    if (channel === 'PHONE' && !phone) {
      throw new BadRequestException('Phone number is required when OTP channel is PHONE');
    }

    if (phone) {
      const existingPhone = await this.prisma.user.findUnique({ where: { phone } });
      if (existingPhone) {
        throw new ConflictException('An account with this phone number already exists');
      }
    }

    if (phone) { const dup = await this.prisma.user.findUnique({ where: { phone } }); if (dup) throw new ConflictException("An account with this phone number already exists"); }

    const passwordHash = await hashPassword(dto.password);
    const tenantId = dto.tenantId ?? randomUUID();

    let user;
    try {
      user = await this.prisma.user.create({
        data: {
          email,
          phone,
          fullName: dto.fullName.trim(),
          passwordHash,
          isVerified: false,
        },
      });
    } catch (err: any) {
      if (err?.code === 'P2002') {
        throw new ConflictException('An account with this email or phone number already exists');
      }
      throw err;
    }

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

    const verification = await this.createAndDispatchOtp({
      userId: user.id,
      tenantId,
      channel,
      destination: channel === 'PHONE' ? phone! : email,
      correlationId: meta.correlationId,
    });

    const session = await this.issueSessionTokens({
      userId: user.id,
      email: user.email,
      fullName: user.fullName,
      isVerified: user.isVerified,
      mustChangePassword: false,
      tenantId,
      role: 'ORG_OWNER',
      hasAllBranchAccess: true,
      allowedBranchIds: [],
      activeBranchId: null,
      meta,
    });

    return {
      ...session,
      verification,
    };
  }

  async verifyOtp(dto: VerifyOtpDto, meta: { ipAddress?: string; userAgent?: string }) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new NotFoundException('Account not found');
    }

    const challenge = await this.prisma.otpChallenge.findFirst({
      where: {
        userId: user.id,
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!challenge) {
      throw new BadRequestException('OTP expired or not found. Please request a new code.');
    }

    if (challenge.attempts >= challenge.maxAttempts) {
      throw new HttpException(
        'Too many invalid OTP attempts. Request a new code.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const incomingHash = Buffer.from(hashOpaqueToken(dto.code.trim()), 'hex');
    const storedHash = Buffer.from(challenge.codeHash, 'hex');
    const matches =
      incomingHash.length === storedHash.length && timingSafeEqual(incomingHash, storedHash);

    if (!matches) {
      await this.prisma.otpChallenge.update({
        where: { id: challenge.id },
        data: { attempts: { increment: 1 } },
      });
      throw new BadRequestException('Invalid verification code');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.otpChallenge.update({
        where: { id: challenge.id },
        data: { consumedAt: new Date() },
      });
      await tx.user.update({
        where: { id: user.id },
        data: { isVerified: true, verifiedAt: new Date() },
      });
    });

    const membership = await this.prisma.withRlsContext({ userId: user.id }, async (tx) =>
      tx.tenantMembership.findFirst({ where: { userId: user.id, status: 'ACTIVE' } }),
    );

    if (membership) {
      await this.prisma.withRlsContext(
        { tenantId: membership.tenantId, userId: user.id },
        async (tx) => {
          await tx.authAuditLog.create({
            data: {
              tenantId: membership.tenantId,
              userId: user.id,
              action: 'OTP_VERIFIED',
              ipAddress: meta.ipAddress ?? null,
              userAgent: meta.userAgent ?? null,
              metadata: { channel: challenge.channel },
            },
          });
        },
      );
    }

    return {
      verified: true,
      verifiedAt: new Date().toISOString(),
      channel: challenge.channel,
    };
  }

  async resendOtp(dto: ResendOtpDto, correlationId: string) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new NotFoundException('Account not found');
    }

    const recent = await this.prisma.otpChallenge.findFirst({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
    });

    if (recent && Date.now() - recent.createdAt.getTime() < 60_000) {
      throw new HttpException(
        'Please wait 60 seconds before requesting another OTP code.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const channel = dto.channel ?? (recent?.channel as 'EMAIL' | 'PHONE') ?? 'EMAIL';
    if (channel === 'PHONE' && !user.phone) {
      throw new BadRequestException('No phone number registered on this account');
    }

    const membership = await this.prisma.withRlsContext({ userId: user.id }, async (tx) =>
      tx.tenantMembership.findFirst({ where: { userId: user.id, status: 'ACTIVE' } }),
    );

    return this.createAndDispatchOtp({
      userId: user.id,
      tenantId: membership?.tenantId ?? randomUUID(),
      channel,
      destination: channel === 'PHONE' ? user.phone! : user.email,
      correlationId,
    });
  }

  private async createAndDispatchOtp(params: {
    userId: string;
    tenantId: string;
    channel: 'EMAIL' | 'PHONE';
    destination: string;
    correlationId: string;
    purpose?: 'REGISTRATION' | 'PASSWORD_RESET';
  }) {
    const code = randomInt(100000, 1000000).toString();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await this.prisma.$transaction(async (tx) => {
      await tx.otpChallenge.create({
        data: {
          userId: params.userId,
          channel: params.channel,
          destination: params.destination,
          purpose: params.purpose ?? 'REGISTRATION',
          codeHash: hashOpaqueToken(code),
          expiresAt,
        },
      });

      await tx.outboxEvent.create({
        data: {
          eventType: 'identity.otp.requested',
          eventVersion: '1.0',
          tenantId: params.tenantId,
          correlationId: params.correlationId,
          payload: {
            userId: params.userId,
            channel: params.channel,
            destination: maskDestination(params.channel, params.destination),
            expiresAt: expiresAt.toISOString(),
          },
        },
      });
    });

    const notifUrl = this.config.get<string>('NOTIFICATION_SERVICE_URL', 'http://localhost:3007');
    const internalKey = this.config.get<string>('INTERNAL_SERVICE_KEY', '');
    if (internalKey) {
      fetch(`${notifUrl}/api/v1/notifications/internal/send-otp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-internal-key': internalKey,
        },
        signal: AbortSignal.timeout(3000),
        body: JSON.stringify({
          tenantId: params.tenantId,
          channel: params.channel,
          destination: params.destination,
          code,
        }),
      }).catch(() => undefined);
    }

    const isDev = this.config.get('NODE_ENV', 'development') !== 'production';
    if (isDev) {
      this.logger.info(
        `[DEV OTP] ${params.channel} -> ${params.destination} | Code: ${code}`,
        { tenantId: params.tenantId, correlationId: params.correlationId },
      );
    }

    return {
      required: true,
      channel: params.channel,
      destination: maskDestination(params.channel, params.destination),
      expiresAt: expiresAt.toISOString(),
      ...(isDev ? { devOtpPreview: code } : {}),
    };
  }

  async changePassword(
    actor: AuthenticatedJwtPayload,
    dto: ChangePasswordDto,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: actor.sub } });
    const valid = await verifyPassword(dto.currentPassword, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Current password is incorrect');
    }
    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException('New password must differ from current password');
    }

    const newHash = await hashPassword(dto.newPassword);
    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: newHash, mustChangePassword: false },
    });

    await this.prisma.withRlsContext({ tenantId: actor.tenantId, userId: user.id }, async (tx) => {
      await tx.refreshToken.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await tx.authAuditLog.create({
        data: {
          tenantId: actor.tenantId,
          userId: user.id,
          action: 'PASSWORD_CHANGED',
          ipAddress: meta.ipAddress ?? null,
          userAgent: meta.userAgent ?? null,
        },
      });
    });

    return { changed: true, mustChangePassword: false };
  }

  async forgotPassword(dto: ForgotPasswordDto, correlationId: string) {
    const ident = dto.identifier.trim();
    const user = await this.prisma.user.findFirst({
      where: {
        OR: [{ email: ident.toLowerCase() }, { phone: ident }],
      },
    });

    // Zero user enumeration: always respond cleanly
    if (!user || !user.isActive) {
      return {
        requested: true,
        message: 'If an account matches that email or phone, a 6-digit recovery code was sent.',
      };
    }

    const recent = await this.prisma.otpChallenge.findFirst({
      where: { userId: user.id, purpose: 'PASSWORD_RESET' },
      orderBy: { createdAt: 'desc' },
    });
    if (recent && Date.now() - recent.createdAt.getTime() < 60_000) {
      throw new HttpException(
        'Please wait 60 seconds before requesting another recovery code.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const channel: 'EMAIL' | 'PHONE' =
      dto.channel ?? (ident.includes('@') ? 'EMAIL' : user.phone ? 'PHONE' : 'EMAIL');
    const destination = channel === 'PHONE' ? user.phone : user.email;
    if (!destination) {
      throw new BadRequestException('No phone number registered on this account');
    }

    const membership = await this.prisma.withRlsContext({ userId: user.id }, async (tx) =>
      tx.tenantMembership.findFirst({ where: { userId: user.id, status: 'ACTIVE' } }),
    );

    const verification = await this.createAndDispatchOtp({
      userId: user.id,
      tenantId: membership?.tenantId ?? randomUUID(),
      channel,
      destination,
      correlationId,
      purpose: 'PASSWORD_RESET',
    });

    return {
      requested: true,
      message: 'If an account matches that email or phone, a 6-digit recovery code was sent.',
      ...verification,
    };
  }

  async resetPassword(
    dto: ResetPasswordDto,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    const ident = dto.identifier.trim();
    const user = await this.prisma.user.findFirst({
      where: {
        OR: [{ email: ident.toLowerCase() }, { phone: ident }],
      },
    });
    if (!user) {
      throw new BadRequestException('Invalid recovery code or account');
    }

    const challenge = await this.prisma.otpChallenge.findFirst({
      where: {
        userId: user.id,
        purpose: 'PASSWORD_RESET',
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!challenge) {
      throw new BadRequestException('Recovery code expired or not found. Request a new code.');
    }
    if (challenge.attempts >= challenge.maxAttempts) {
      throw new HttpException('Too many failed attempts. Request a new code.', HttpStatus.TOO_MANY_REQUESTS);
    }

    const incomingHash = Buffer.from(hashOpaqueToken(dto.code.trim()), 'hex');
    const storedHash = Buffer.from(challenge.codeHash, 'hex');
    const matches = incomingHash.length === storedHash.length && timingSafeEqual(incomingHash, storedHash);
    if (!matches) {
      await this.prisma.otpChallenge.update({
        where: { id: challenge.id },
        data: { attempts: { increment: 1 } },
      });
      throw new BadRequestException('Invalid recovery code');
    }

    const newHash = await hashPassword(dto.newPassword);
    await this.prisma.$transaction(async (tx) => {
      await tx.otpChallenge.update({
        where: { id: challenge.id },
        data: { consumedAt: new Date() },
      });
      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash: newHash, mustChangePassword: false, isVerified: true, verifiedAt: user.verifiedAt ?? new Date() },
      });
    });

    const membership = await this.prisma.withRlsContext({ userId: user.id }, async (tx) =>
      tx.tenantMembership.findFirst({ where: { userId: user.id, status: 'ACTIVE' } }),
    );
    if (membership) {
      await this.prisma.withRlsContext({ tenantId: membership.tenantId, userId: user.id }, async (tx) => {
        await tx.refreshToken.updateMany({
          where: { userId: user.id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await tx.authAuditLog.create({
          data: {
            tenantId: membership.tenantId,
            userId: user.id,
            action: 'PASSWORD_RESET_SUCCESS',
            ipAddress: meta.ipAddress ?? null,
            userAgent: meta.userAgent ?? null,
          },
        });
      });
    }

    return { reset: true };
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
      isVerified: user.isVerified,
      mustChangePassword: user.mustChangePassword,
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
      isVerified: user.isVerified,
      mustChangePassword: user.mustChangePassword,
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

  async listEmployees(tenantId: string) {
    return this.prisma.withRlsContext({ tenantId }, async (tx) => {
      return tx.tenantMembership.findMany({
        where: { tenantId },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              fullName: true,
              phone: true,
              isActive: true,
              isVerified: true,
            },
          },
        },
        orderBy: { createdAt: 'asc' },
      });
    });
  }

  async createEmployee(
    actor: AuthenticatedJwtPayload,
    dto: CreateEmployeeDto,
    meta: { ipAddress?: string; userAgent?: string; correlationId: string },
  ) {
    if (dto.role === 'ORG_OWNER' && actor.role !== 'ORG_OWNER') {
      throw new ForbiddenException('Only an Organization Owner can assign ORG_OWNER role');
    }

    const email = dto.email.trim().toLowerCase();
    let user = await this.prisma.user.findUnique({ where: { email } });

    if (!user) {
      if (!dto.temporaryPassword) {
        throw new BadRequestException(
          'temporaryPassword is required when creating a new user account',
        );
      }
      const passwordHash = await hashPassword(dto.temporaryPassword);
      user = await this.prisma.user.create({
        data: {
          email,
          phone: dto.phone?.trim() || null,
          fullName: dto.fullName.trim(),
          passwordHash,
          isVerified: true,
          mustChangePassword: true,
        },
      });
    }

    return this.prisma.withRlsContext({ tenantId: actor.tenantId }, async (tx) => {
      const existingMembership = await tx.tenantMembership.findUnique({
        where: {
          tenantId_userId: { tenantId: actor.tenantId, userId: user.id },
        },
      });
      if (existingMembership) {
        throw new ConflictException('User is already a member of this pharmacy organization');
      }

      const membership = await tx.tenantMembership.create({
        data: {
          tenantId: actor.tenantId,
          userId: user.id,
          role: dto.role,
          hasAllBranchAccess: dto.hasAllBranchAccess ?? false,
          allowedBranchIds: dto.allowedBranchIds ?? [],
          status: 'ACTIVE',
        },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              fullName: true,
              phone: true,
              isActive: true,
              isVerified: true,
            },
          },
        },
      });

      await tx.authAuditLog.create({
        data: {
          tenantId: actor.tenantId,
          userId: actor.sub,
          action: 'EMPLOYEE_ADDED',
          ipAddress: meta.ipAddress ?? null,
          userAgent: meta.userAgent ?? null,
          metadata: { targetUserId: user.id, role: dto.role },
        },
      });

      await tx.outboxEvent.create({
        data: {
          eventType: 'identity.employee.invited',
          eventVersion: '1.0',
          tenantId: actor.tenantId,
          correlationId: meta.correlationId,
          payload: {
            membershipId: membership.id,
            userId: user.id,
            email: user.email,
            fullName: user.fullName,
            role: dto.role,
          },
        },
      });

      return membership;
    });
  }

  async updateEmployee(
    actor: AuthenticatedJwtPayload,
    membershipId: string,
    dto: UpdateEmployeeDto,
    meta: { ipAddress?: string; userAgent?: string },
  ) {
    if (dto.role === 'ORG_OWNER' && actor.role !== 'ORG_OWNER') {
      throw new ForbiddenException('Only an Organization Owner can assign ORG_OWNER role');
    }

    return this.prisma.withRlsContext({ tenantId: actor.tenantId }, async (tx) => {
      const target = await tx.tenantMembership.findFirst({
        where: { id: membershipId, tenantId: actor.tenantId },
      });
      if (!target) {
        throw new NotFoundException('Employee membership not found');
      }
      if (target.userId === actor.sub && dto.status === 'SUSPENDED') {
        throw new BadRequestException('You cannot suspend your own membership');
      }

      const updated = await tx.tenantMembership.update({
        where: { id: target.id },
        data: {
          role: dto.role,
          hasAllBranchAccess: dto.hasAllBranchAccess,
          allowedBranchIds: dto.allowedBranchIds,
          status: dto.status,
        },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              fullName: true,
              phone: true,
              isActive: true,
              isVerified: true,
            },
          },
        },
      });

      await tx.authAuditLog.create({
        data: {
          tenantId: actor.tenantId,
          userId: actor.sub,
          action: 'EMPLOYEE_UPDATED',
          ipAddress: meta.ipAddress ?? null,
          userAgent: meta.userAgent ?? null,
          metadata: { membershipId, changes: { ...dto } },
        },
      });

      return updated;
    });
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
    isVerified: boolean;
    mustChangePassword: boolean;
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
        isVerified: params.isVerified,
        mustChangePassword: params.mustChangePassword,
      },
      context: payload,
    };
  }
}
