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
import { PERMISSIONS } from '@medistock/contracts';
import { CORRELATION_ID_HEADER, resolveCorrelationId } from '@medistock/observability';
import { InventoryRequest, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard, RequirePermissions } from '../auth/permissions.guard';
import {
  AdjustStockDto,
  CreateRecallDto,
  ReceiveBatchDto,
  ReceiveBulkBatchesDto,
  ReservationActionDto,
  ReserveStockDto,
  ReturnRestockDto,
} from './dto/inventory.dto';
import { InventoryService } from './inventory.service';

@ApiTags('Inventory & FEFO Batches')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('api/v1/inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Get('batches')
  @RequirePermissions(PERMISSIONS.INVENTORY_READ)
  listBatches(
    @Req() req: InventoryRequest,
    @Query('branchId') branchId?: string,
    @Query('medicineId') medicineId?: string,
    @Query('status') status?: string,
  ) {
    return this.inventoryService.listBatches(req.user, { branchId, medicineId, status });
  }

  @Get('batches/:id/movements')
  @RequirePermissions(PERMISSIONS.INVENTORY_READ)
  getBatchMovements(@Param('id', ParseUUIDPipe) id: string, @Req() req: InventoryRequest) {
    return this.inventoryService.getBatchMovements(req.user, id);
  }

  @Get('stock/summary')
  @RequirePermissions(PERMISSIONS.INVENTORY_READ)
  getSummary(
    @Query('branchId', ParseUUIDPipe) branchId: string,
    @Req() req: InventoryRequest,
  ) {
    return this.inventoryService.getBranchStockSummary(req.user, branchId);
  }

  @Get('expiry-dashboard')
  @RequirePermissions(PERMISSIONS.INVENTORY_READ)
  getExpiryDashboard(
    @Req() req: InventoryRequest,
    @Query('branchId') branchId?: string,
  ) {
    return this.inventoryService.getExpiryDashboard(req.user, branchId);
  }

  @Post('batches/receive')
  @RequirePermissions(PERMISSIONS.INVENTORY_ADJUST)
  receiveBatch(@Body() dto: ReceiveBatchDto, @Req() req: InventoryRequest) {
    return this.inventoryService.receiveBatch(
      req.user,
      dto,
      resolveCorrelationId(req.headers[CORRELATION_ID_HEADER]),
    );
  }

  @Post('batches/receive-bulk')
  @RequirePermissions(PERMISSIONS.PROCUREMENT_RECEIVE_GRN)
  receiveBulkBatches(@Body() dto: ReceiveBulkBatchesDto, @Req() req: InventoryRequest) {
    return this.inventoryService.receiveBulkBatches(
      req.user,
      dto,
      resolveCorrelationId(req.headers[CORRELATION_ID_HEADER]),
    );
  }

  @Post('stock/reserve')
  @RequirePermissions(PERMISSIONS.POS_SELL)
  reserveStock(@Body() dto: ReserveStockDto, @Req() req: InventoryRequest) {
    return this.inventoryService.reserveStockFefo(
      req.user,
      dto,
      resolveCorrelationId(req.headers[CORRELATION_ID_HEADER]),
    );
  }

  @Post('stock/commit')
  @RequirePermissions(PERMISSIONS.POS_SELL)
  commitReservation(@Body() dto: ReservationActionDto, @Req() req: InventoryRequest) {
    return this.inventoryService.commitReservation(
      req.user,
      dto,
      resolveCorrelationId(req.headers[CORRELATION_ID_HEADER]),
    );
  }

  @Post('stock/release')
  @RequirePermissions(PERMISSIONS.POS_SELL)
  releaseReservation(@Body() dto: ReservationActionDto, @Req() req: InventoryRequest) {
    return this.inventoryService.releaseReservation(req.user, dto);
  }

  @Post('batches/:id/adjust')
  @RequirePermissions(PERMISSIONS.INVENTORY_ADJUST)
  adjustBatch(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdjustStockDto,
    @Req() req: InventoryRequest,
  ) {
    return this.inventoryService.adjustBatch(
      req.user,
      id,
      dto,
      resolveCorrelationId(req.headers[CORRELATION_ID_HEADER]),
    );
  }

  @Post('recalls')
  @RequirePermissions(PERMISSIONS.INVENTORY_RECALL)
  recallBatch(@Body() dto: CreateRecallDto, @Req() req: InventoryRequest) {
    return this.inventoryService.recallBatch(
      req.user,
      dto,
      resolveCorrelationId(req.headers[CORRELATION_ID_HEADER]),
    );
  }

  @Post('stock/return-restock')
  @RequirePermissions(PERMISSIONS.POS_RETURN)
  returnRestock(@Body() dto: ReturnRestockDto, @Req() req: InventoryRequest) {
    return this.inventoryService.restockReturn(
      req.user,
      dto,
      resolveCorrelationId(req.headers[CORRELATION_ID_HEADER]),
    );
  }
}
