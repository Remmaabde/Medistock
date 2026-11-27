import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { resolveCorrelationId, CORRELATION_ID_HEADER } from '@medistock/observability';
import { PERMISSIONS } from '@medistock/contracts';
import { AuthService } from './auth.service';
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
  VerifyOtpDto,
  UpdateEmployeeDto,
} from './dto/auth.dto';
import { AuthenticatedRequest, JwtAuthGuard } from './auth.guard';

@ApiTags('Auth')
@Controller('api/v1/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register-owner')
  registerOwner(@Body() dto: RegisterOwnerDto, @Req() req: Request) {
    return this.authService.registerOwner(dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      correlationId: resolveCorrelationId(req.headers[CORRELATION_ID_HEADER]),
    });
  }

  @Post('verify-otp')
  verifyOtp(@Body() dto: VerifyOtpDto, @Req() req: Request) {
    return this.authService.verifyOtp(dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }

  @Post('resend-otp')
  resendOtp(@Body() dto: ResendOtpDto, @Req() req: Request) {
    return this.authService.resendOtp(
      dto,
      resolveCorrelationId(req.headers[CORRELATION_ID_HEADER]),
    );
  }

  @Post('forgot-password')
  forgotPassword(@Body() dto: ForgotPasswordDto, @Req() req: Request) {
    return this.authService.forgotPassword(
      dto,
      resolveCorrelationId(req.headers[CORRELATION_ID_HEADER]),
    );
  }

  @Post('reset-password')
  resetPassword(@Body() dto: ResetPasswordDto, @Req() req: Request) {
    return this.authService.resetPassword(dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('change-password')
  changePassword(@Body() dto: ChangePasswordDto, @Req() req: AuthenticatedRequest) {
    return this.authService.changePassword(req.user, dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }

  @Post('login')
  login(@Body() dto: LoginDto, @Req() req: Request) {
    return this.authService.login(dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      correlationId: resolveCorrelationId(req.headers[CORRELATION_ID_HEADER]),
    });
  }

  @Post('refresh')
  refresh(@Body() dto: RefreshTokenDto, @Req() req: Request) {
    return this.authService.refresh(dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }

  @Post('logout')
  logout(@Body() dto: RefreshTokenDto) {
    return this.authService.logout(dto.refreshToken);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('switch-context')
  switchContext(@Body() dto: SwitchContextDto, @Req() req: AuthenticatedRequest) {
    return this.authService.switchContext(req.user, dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@Req() req: AuthenticatedRequest) {
    return {
      user: {
        id: req.user.sub,
        email: req.user.email,
      },
      context: req.user,
    };
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('employees')
  listEmployees(@Req() req: AuthenticatedRequest) {
    if (!req.user.permissions.includes(PERMISSIONS.USER_READ)) {
      throw new ForbiddenException('Missing user:read permission');
    }
    return this.authService.listEmployees(req.user.tenantId);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('employees')
  createEmployee(@Body() dto: CreateEmployeeDto, @Req() req: AuthenticatedRequest) {
    if (!req.user.permissions.includes(PERMISSIONS.USER_INVITE)) {
      throw new ForbiddenException('Missing user:invite permission');
    }
    return this.authService.createEmployee(req.user, dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
      correlationId: resolveCorrelationId(req.headers[CORRELATION_ID_HEADER]),
    });
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Patch('employees/:id')
  updateEmployee(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEmployeeDto,
    @Req() req: AuthenticatedRequest,
  ) {
    if (!req.user.permissions.includes(PERMISSIONS.USER_MANAGE)) {
      throw new ForbiddenException('Missing user:manage permission');
    }
    return this.authService.updateEmployee(req.user, id, dto, {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('audit-logs')
  auditLogs(@Req() req: AuthenticatedRequest) {
    if (!req.user.permissions.includes(PERMISSIONS.AUDIT_READ)) {
      throw new ForbiddenException('Missing audit:read permission');
    }
    return this.authService.getAuditLogs(req.user.tenantId, req.user.sub);
  }
}
