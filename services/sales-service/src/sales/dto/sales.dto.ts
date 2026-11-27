import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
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
import { PAYMENT_METHODS } from '@medistock/contracts';

export class CheckoutLineDto {
  @ApiProperty()
  @IsUUID()
  medicineId!: string;

  @ApiProperty({ example: 2 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity!: number;

  @ApiPropertyOptional({ enum: ["BOX", "STRIP", "UNIT"], default: "UNIT" })
  @IsOptional()
  @IsIn(["BOX", "STRIP", "UNIT"])
  unitType?: "BOX" | "STRIP" | "UNIT";
}

export class CheckoutDto {
  @ApiProperty()
  @IsUUID()
  branchId!: string;

  @ApiProperty({ type: [CheckoutLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CheckoutLineDto)
  items!: CheckoutLineDto[];

  @ApiProperty({ enum: PAYMENT_METHODS, example: 'CASH' })
  @IsIn(PAYMENT_METHODS)
  paymentMethod!: string;

  @ApiPropertyOptional({ example: 'TLB-9948123' })
  @IsOptional()
  @IsString()
  paymentReference?: string;

  @ApiPropertyOptional({ description: 'Verified Chapa/Telebirr payment intent txRef' })
  @IsOptional()
  @IsString()
  paymentIntentTxRef?: string;

  @ApiPropertyOptional({ example: 500 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  amountTendered?: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  discountEtb?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  customerName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  customerPhone?: string;

  @ApiPropertyOptional({ description: 'Mandatory for Controlled / Psychotropic drugs' })
  @IsOptional()
  @IsString()
  prescriptionRef?: string;

  @ApiPropertyOptional({ description: 'Fayda / Kebele / National ID for controlled substances' })
  @IsOptional()
  @IsString()
  patientNationalId?: string;

  @ApiPropertyOptional({ description: 'Mandatory for controlled substances' })
  @IsOptional()
  @IsString()
  prescriberName?: string;

  @ApiPropertyOptional({ description: 'Mandatory for controlled substances' })
  @IsOptional()
  @IsString()
  prescriberLicense?: string;

  @ApiPropertyOptional({ description: 'CBHI Woreda / Corporate insurer name' })
  @IsOptional()
  @IsString()
  payerOrgName?: string;

  @ApiPropertyOptional({ description: 'Member insurance / CBHI card ID' })
  @IsOptional()
  @IsString()
  memberInsuranceId?: string;

  @ApiPropertyOptional({ example: 80 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  coveragePercent?: number;

  @ApiPropertyOptional({ enum: ['CASH', 'TELEBIRR', 'CBE_BIRR', 'BANK_TRANSFER', 'CARD'], default: 'CASH' })
  @IsOptional()
  @IsIn(['CASH', 'TELEBIRR', 'CBE_BIRR', 'BANK_TRANSFER', 'CARD'])
  copayPaymentMethod?: string;
}

export class ReturnLineDto {
  @ApiProperty()
  @IsUUID()
  saleItemId!: string;

  @ApiProperty()
  @IsUUID()
  batchId!: string;

  @ApiProperty({ example: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantityReturned!: number;

  @ApiProperty({ enum: ['RESELLABLE', 'DAMAGED'] })
  @IsIn(['RESELLABLE', 'DAMAGED'])
  condition!: 'RESELLABLE' | 'DAMAGED';
}

export class CreateReturnDto {
  @ApiProperty({ example: 'Customer purchased wrong strength; blister unopened' })
  @IsString()
  @MinLength(3)
  reason!: string;

  @ApiProperty({ enum: PAYMENT_METHODS, default: 'CASH' })
  @IsIn(PAYMENT_METHODS)
  refundMethod!: string;

  @ApiProperty({ type: [ReturnLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ReturnLineDto)
  items!: ReturnLineDto[];
}
