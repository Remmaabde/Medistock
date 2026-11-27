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
import { JwtAuthGuard, ProcurementRequest } from '../auth/jwt-auth.guard';
import { PermissionsGuard, RequirePermissions } from '../auth/permissions.guard';
import {
  CreateGrnDto,
  CreatePurchaseOrderDto,
  CreateSupplierDto,
  RecordSupplierPaymentDto,
} from './dto/procurement.dto';
import { ProcurementService } from './procurement.service';

@ApiTags('Procurement & GRN')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('api/v1/procurement')
export class ProcurementController {
  constructor(private readonly procurementService: ProcurementService) {}

  @Get('suppliers')
  @RequirePermissions(PERMISSIONS.PROCUREMENT_READ)
  listSuppliers(@Req() req: ProcurementRequest) {
    return this.procurementService.listSuppliers(req.user.tenantId);
  }

  @Post('suppliers')
  @RequirePermissions(PERMISSIONS.PROCUREMENT_CREATE_PO)
  createSupplier(@Body() dto: CreateSupplierDto, @Req() req: ProcurementRequest) {
    return this.procurementService.createSupplier(req.user.tenantId, dto);
  }

  @Get('purchase-orders')
  @RequirePermissions(PERMISSIONS.PROCUREMENT_READ)
  listPurchaseOrders(
    @Req() req: ProcurementRequest,
    @Query('branchId') branchId?: string,
  ) {
    return this.procurementService.listPurchaseOrders(req.user, branchId);
  }

  @Post('purchase-orders')
  @RequirePermissions(PERMISSIONS.PROCUREMENT_CREATE_PO)
  createPurchaseOrder(@Body() dto: CreatePurchaseOrderDto, @Req() req: ProcurementRequest) {
    return this.procurementService.createPurchaseOrder(
      req.user,
      dto,
      resolveCorrelationId(req.headers[CORRELATION_ID_HEADER]),
    );
  }

  @Post('purchase-orders/:id/payments')
  @RequirePermissions(PERMISSIONS.PROCUREMENT_CREATE_PO)
  recordPayment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordSupplierPaymentDto,
    @Req() req: ProcurementRequest,
  ) {
    return this.procurementService.recordPoPayment(
      req.user,
      id,
      dto,
      resolveCorrelationId(req.headers[CORRELATION_ID_HEADER]),
    );
  }

  @Post('purchase-orders/:id/send')
  @RequirePermissions(PERMISSIONS.PROCUREMENT_CREATE_PO)
  markPoSent(@Param('id', ParseUUIDPipe) id: string, @Req() req: ProcurementRequest) {
    return this.procurementService.markPoSent(req.user, id);
  }

  @Get('grns')
  @RequirePermissions(PERMISSIONS.PROCUREMENT_READ)
  listGrns(@Req() req: ProcurementRequest, @Query('branchId') branchId?: string) {
    return this.procurementService.listGrns(req.user, branchId);
  }

  @Post('grns')
  @RequirePermissions(PERMISSIONS.PROCUREMENT_RECEIVE_GRN)
  receiveGoods(@Body() dto: CreateGrnDto, @Req() req: ProcurementRequest) {
    const rawIdem = req.headers[IDEMPOTENCY_KEY_HEADER];
    const idempotencyKey =
      typeof rawIdem === 'string' && rawIdem.trim() ? rawIdem.trim() : randomUUID();

    return this.procurementService.receiveGoods(
      req.user,
      dto,
      req.headers.authorization || '',
      idempotencyKey,
      resolveCorrelationId(req.headers[CORRELATION_ID_HEADER]),
    );
  }
}
