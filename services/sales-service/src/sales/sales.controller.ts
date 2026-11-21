import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { randomUUID } from 'node:crypto';
import { PERMISSIONS } from '@medistock/contracts';
import {
  CORRELATION_ID_HEADER,
  IDEMPOTENCY_KEY_HEADER,
  resolveCorrelationId,
} from '@medistock/observability';
import { JwtAuthGuard, SalesRequest } from '../auth/jwt-auth.guard';
import { PermissionsGuard, RequirePermissions } from '../auth/permissions.guard';
import { CheckoutDto, CreateReturnDto } from './dto/sales.dto';
import { SalesService } from './sales.service';

@ApiTags('Sales & POS')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('api/v1/sales')
export class SalesController {
  constructor(private readonly salesService: SalesService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.POS_SELL)
  listSales(@Req() req: SalesRequest, @Query('branchId') branchId?: string) {
    return this.salesService.listSales(req.user, branchId);
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.POS_SELL)
  getSale(@Param('id', ParseUUIDPipe) id: string, @Req() req: SalesRequest) {
    return this.salesService.getSale(req.user, id);
  }

  @Post('checkout')
  @RequirePermissions(PERMISSIONS.POS_SELL)
  checkout(@Body() dto: CheckoutDto, @Req() req: SalesRequest) {
    const rawIdem = req.headers[IDEMPOTENCY_KEY_HEADER];
    const idempotencyKey =
      typeof rawIdem === 'string' && rawIdem.trim() ? rawIdem.trim() : randomUUID();

    return this.salesService.checkout(
      req.user,
      dto,
      req.headers.authorization || '',
      idempotencyKey,
      resolveCorrelationId(req.headers[CORRELATION_ID_HEADER]),
    );
  }

  @Post(':id/returns')
  @RequirePermissions(PERMISSIONS.POS_RETURN)
  processReturn(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateReturnDto,
    @Req() req: SalesRequest,
  ) {
    const rawIdem = req.headers[IDEMPOTENCY_KEY_HEADER];
    const idempotencyKey =
      typeof rawIdem === 'string' && rawIdem.trim() ? rawIdem.trim() : randomUUID();

    return this.salesService.processReturn(
      req.user,
      id,
      dto,
      req.headers.authorization || '',
      idempotencyKey,
      resolveCorrelationId(req.headers[CORRELATION_ID_HEADER]),
    );
  }
}
