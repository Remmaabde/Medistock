import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class ReceiveBatchDto {
  @ApiProperty()
  @IsUUID()
  branchId!: string;

  @ApiProperty()
  @IsUUID()
  medicineId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @ApiProperty({ example: 'AMX-2026-09A' })
  @IsString()
  @MinLength(1)
  batchNumber!: string;

  @ApiPropertyOptional({ example: '2026-01-15' })
  @IsOptional()
  @IsDateString()
  manufacturingDate?: string;

  @ApiProperty({ example: '2027-08-31' })
  @IsDateString()
  expiryDate!: string;

  @ApiProperty({ example: 100 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity!: number;

  @ApiProperty({ example: 95.5 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  purchasePriceEtb!: number;

  @ApiPropertyOptional({ default: 'OPENING_STOCK' })
  @IsOptional()
  @IsString()
  referenceType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  referenceId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class ReserveLineDto {
  @ApiProperty()
  @IsUUID()
  medicineId!: string;

  @ApiProperty({ example: 2 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity!: number;
}

export class ReserveStockDto {
  @ApiProperty()
  @IsUUID()
  branchId!: string;

  @ApiProperty({ example: 'sale-uuid-or-idempotency-key' })
  @IsString()
  @MinLength(3)
  reservationRef!: string;

  @ApiPropertyOptional({ default: 300 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(30)
  @Max(3600)
  ttlSeconds?: number = 300;

  @ApiProperty({ type: [ReserveLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ReserveLineDto)
  items!: ReserveLineDto[];
}

export class ReservationActionDto {
  @ApiProperty()
  @IsUUID()
  branchId!: string;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  reservationRef!: string;
}

export const ADJUSTMENT_TYPES = [
  'ADJUSTMENT_IN',
  'ADJUSTMENT_OUT',
  'DAMAGE',
  'QUARANTINE',
  'COUNT_VARIANCE',
] as const;

export class AdjustStockDto {
  @ApiProperty({ enum: ADJUSTMENT_TYPES })
  @IsIn(ADJUSTMENT_TYPES)
  adjustmentType!: (typeof ADJUSTMENT_TYPES)[number];

  @ApiProperty({ example: 5 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity!: number;

  @ApiProperty({ example: 'Damaged strip found during weekly shelf inspection' })
  @IsString()
  @MinLength(3)
  reason!: string;
}

export class CreateRecallDto {
  @ApiProperty({ example: 'AMX-2026-BAD' })
  @IsString()
  @MinLength(1)
  batchNumber!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  medicineId?: string;

  @ApiPropertyOptional({ example: 'EFDA-RECALL-2026-14' })
  @IsOptional()
  @IsString()
  efdaReference?: string;

  @ApiProperty({ example: 'EFDA quality alert — potency variance detected' })
  @IsString()
  @MinLength(5)
  reason!: string;
}

export class ReturnRestockDto {
  @ApiProperty()
  @IsUUID()
  branchId!: string;

  @ApiProperty()
  @IsUUID()
  batchId!: string;

  @ApiProperty({ example: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity!: number;

  @ApiProperty({ enum: ['RESELLABLE', 'DAMAGED'] })
  @IsIn(['RESELLABLE', 'DAMAGED'])
  condition!: 'RESELLABLE' | 'DAMAGED';

  @ApiProperty()
  @IsString()
  referenceId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}

export class ReceiveBulkBatchItemDto {
  @ApiProperty()
  @IsUUID()
  medicineId!: string;

  @ApiProperty({ example: 'AMX-2026-09A' })
  @IsString()
  @MinLength(1)
  batchNumber!: string;

  @ApiPropertyOptional({ example: '2026-01-15' })
  @IsOptional()
  @IsDateString()
  manufacturingDate?: string;

  @ApiProperty({ example: '2027-08-31' })
  @IsDateString()
  expiryDate!: string;

  @ApiProperty({ example: 100 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity!: number;

  @ApiProperty({ example: 95.5 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  purchasePriceEtb!: number;
}

export class ReceiveBulkBatchesDto {
  @ApiProperty()
  @IsUUID()
  branchId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @ApiProperty({ example: 'GRN' })
  @IsString()
  @MinLength(2)
  referenceType!: string;

  @ApiProperty({ example: 'GRN-2026-0001' })
  @IsString()
  @MinLength(2)
  referenceId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiProperty({ type: [ReceiveBulkBatchItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ReceiveBulkBatchItemDto)
  items!: ReceiveBulkBatchItemDto[];
}

