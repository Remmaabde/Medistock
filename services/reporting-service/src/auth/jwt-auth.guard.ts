import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';

export interface AuthenticatedJwtUser {
  sub: string;
  email: string;
  tenantId: string;
  role: string;
  permissions: string[];
  hasAllBranchAccess: boolean;
  allowedBranchIds: string[];
}

export interface ReportingRequest extends Request {
  user: AuthenticatedJwtUser;
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwtService: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing Bearer token');
    }
    try {
      const payload = await this.jwtService.verifyAsync<AuthenticatedJwtUser>(
        header.slice(7).trim(),
      );
      (req as ReportingRequest).user = payload;
      return true;
    } catch {
      throw new UnauthorizedException('Invalid or expired access token');
    }
  }
}
