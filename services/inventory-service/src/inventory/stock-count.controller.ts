import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  NotFoundException,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';
import { randomUUID } from 'node:crypto';
import { PERMISSIONS } from '@medistock/contracts';
import { CORRELATION_ID_HEADER, resolveCorrelationId } from '@medistock/observability';
import { InventoryRequest, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard, RequirePermissions } from '../auth/permissions.guard';
import { PrismaService } from '../prisma/prisma.service';

class CountLineDto {
  @IsUUID()
  batchId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  countedQty!: number;
}

class SubmitStockCountDto {
  @IsUUID()
  branchId!: string;

  @IsOptional()
  @IsString()
  notes?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CountLineDto)
  items!: CountLineDto[];
}

@ApiTags('Physical Stock Count')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('api/v1/inventory/stock-counts')
export class StockCountController {
  constructor(private readonly prisma: PrismaService) {}

  @Post()
  @RequirePermissions(PERMISSIONS.INVENTORY_ADJUST)
  async reconcileCount(@Body() dto: SubmitStockCountDto, @Req() req: InventoryRequest) {
    const user = req.user;
    if (!user.hasAllBranchAccess && !user.allowedBranchIds.includes(dto.branchId)) {
      throw new ForbiddenException('Not authorized for this branch');
    }

    const countRef = `CNT-${new Date().getFullYear()}-${randomUUID().slice(0, 6).toUpperCase()}`;
    const correlationId = resolveCorrelationId(req.headers[CORRELATION_ID_HEADER]);

    return this.prisma.withTenantRls(user.tenantId, async (tx) => {
      const results: Array<{
        batchId: string;
        batchNumber: string;
        systemQty: number;
        countedQty: number;
        variance: number;
      }> = [];

      for (const line of dto.items) {
        const locked = await tx.$queryRaw<
          Array<{ id: string; branch_id: string; medicine_id: string; batch_number: string; quantity_available: number }>
        >`
          SELECT id, branch_id, medicine_id, batch_number, quantity_available
          FROM batches
          WHERE id = ${line.batchId}::uuid AND tenant_id = ${user.tenantId}::uuid
          FOR UPDATE
        `;
        const batch = locked[0];
        if (!batch) throw new NotFoundException(`Batch ${line.batchId} not found`);
        if (batch.branch_id !== dto.branchId) {
          throw new BadRequestException(`Batch ${batch.batch_number} belongs to a different branch`);
        }

        const variance = line.countedQty - batch.quantity_available;
        if (variance !== 0) {
          await tx.batch.update({
            where: { id: batch.id },
            data: { quantityAvailable: line.countedQty },
          });

          await tx.stockMovement.create({
            data: {
              tenantId: user.tenantId,
              branchId: dto.branchId,
              batchId: batch.id,
              medicineId: batch.medicine_id,
              movementType: 'COUNT_VARIANCE',
              quantityDelta: variance,
              balanceAfter: line.countedQty,
              referenceType: 'STOCK_COUNT',
              referenceId: countRef,
              reason: dto.notes?.trim() || `Physical count reconciliation (${countRef})`,
              actorId: user.sub,
            },
          });
        }

        results.push({
          batchId: batch.id,
          batchNumber: batch.batch_number,
          systemQty: batch.quantity_available,
          countedQty: line.countedQty,
          variance,
        });
      }

      await tx.outboxEvent.create({
        data: {
          eventType: 'inventory.stock_count.completed',
          eventVersion: '1.0',
          tenantId: user.tenantId,
          branchId: dto.branchId,
          correlationId,
          payload: { countRef, reconciledCount: results.length },
        },
      });

      return { countRef, items: results };
    });
  }
}
