import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export const PAYMENT_TERMS = ['CASH_ON_DELIVERY', 'NET_15', 'NET_30', 'NET_60'] as const;

export class CreateSupplierDto {
  @ApiProperty({ example: 'SUP-EPSS-01' })
  @IsString()
  @MinLength(2)
  code!: string;

  @ApiProperty({ example: 'Ethiopian Pharmaceutical Supply Service (EPSS)' })
  @IsString()
  @MinLength(2)
  name!: string;

  @ApiPropertyOptional({ example: '0004567891' })
  @IsOptional()
  @IsString()
  tinNumber?: string;

  @ApiPropertyOptional({ example: 'EFDA-IMP-2026-88' })
  @IsOptional()
  @IsString()
  efdaLicenseNumber?: string;

  @ApiPropertyOptional({ example: 'Dawit Bekele' })
  @IsOptional()
  @IsString()
  contactPerson?: string;

  @ApiPropertyOptional({ example: '+251112751770' })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ example: 'Addis Ababa' })
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional({ enum: PAYMENT_TERMS, default: 'NET_30' })
  @IsOptional()
  @IsIn(PAYMENT_TERMS)
  paymentTerms?: string;
}

export class CreatePurchaseOrderItemDto {
  @ApiProperty()
  @IsUUID()
  medicineId!: string;

  @ApiProperty({ example: 100 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantityOrdered!: number;

  @ApiProperty({ example: 92.5 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  unitCostEtb!: number;
}

export class CreatePurchaseOrderDto {
  @ApiProperty()
  @IsUUID()
  branchId!: string;

  @ApiProperty()
  @IsUUID()
  supplierId!: string;

  @ApiPropertyOptional({ example: '2026-11-25' })
  @IsOptional()
  @IsDateString()
  expectedDeliveryDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ enum: [0, 15, 30, 60], default: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  paymentTermsDays?: number;

  @ApiProperty({ type: [CreatePurchaseOrderItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreatePurchaseOrderItemDto)
  items!: CreatePurchaseOrderItemDto[];
}

export class CreateGrnItemDto {
  @ApiProperty()
  @IsUUID()
  medicineId!: string;

  @ApiProperty({ example: 'AMX-2611-B1' })
  @IsString()
  @MinLength(1)
  batchNumber!: string;

  @ApiPropertyOptional({ example: '2026-03-01' })
  @IsOptional()
  @IsDateString()
  manufacturingDate?: string;

  @ApiProperty({ example: '2028-03-01' })
  @IsDateString()
  expiryDate!: string;

  @ApiProperty({ example: 50 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantityReceived!: number;

  @ApiProperty({ example: 92.5 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  unitCostEtb!: number;
}

export class CreateGrnDto {
  @ApiProperty()
  @IsUUID()
  branchId!: string;

  @ApiProperty()
  @IsUUID()
  supplierId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  purchaseOrderId?: string;

  @ApiPropertyOptional({ example: 'INV-EPSS-88912' })
  @IsOptional()
  @IsString()
  supplierInvoiceNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ enum: [0, 15, 30, 60], default: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  paymentTermsDays?: number;

  @ApiProperty({ type: [CreateGrnItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateGrnItemDto)
  items!: CreateGrnItemDto[];
}

export class RecordSupplierPaymentDto {
  @ApiProperty({ example: 5000 })
  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  amountEtb!: number;

  @ApiProperty({ enum: ['CASH', 'BANK_TRANSFER', 'CBE_BIRR', 'TELEBIRR', 'CHEQUE'] })
  @IsIn(['CASH', 'BANK_TRANSFER', 'CBE_BIRR', 'TELEBIRR', 'CHEQUE'])
  paymentMethod!: string;

  @ApiPropertyOptional({ example: 'CBE-TT-88412' })
  @IsOptional()
  @IsString()
  reference?: string;
}
