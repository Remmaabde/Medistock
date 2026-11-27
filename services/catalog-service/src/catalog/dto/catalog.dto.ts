import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  MinLength,
} from 'class-validator';
import { PRESCRIPTION_CLASSES, SCHEDULE_CLASSES } from '@medistock/contracts';

export const DOSAGE_FORMS = [
  'CAPSULE',
  'TABLET',
  'SYRUP',
  'INJECTION',
  'CREAM',
  'OINTMENT',
  'DROPS',
  'INHALER',
  'SUPPOSITORY',
  'MEDICAL_DEVICE',
  'OTHER',
] as const;

export const STORAGE_CONDITIONS = [
  'ROOM_TEMP_15_25',
  'COOL_8_15',
  'COLD_CHAIN_2_8',
  'FREEZER_BELOW_0',
  'PROTECT_FROM_LIGHT',
] as const;

export class QueryMedicinesDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  q?: string;

  @ApiPropertyOptional({ enum: PRESCRIPTION_CLASSES })
  @IsOptional()
  @IsIn(PRESCRIPTION_CLASSES)
  prescriptionClass?: string;

  @ApiPropertyOptional({ enum: STORAGE_CONDITIONS })
  @IsOptional()
  @IsIn(STORAGE_CONDITIONS)
  storageCondition?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

export class CreateMedicineDto {
  @ApiProperty({ example: 'Azithromycin' })
  @IsString()
  @MinLength(2)
  genericName!: string;

  @ApiPropertyOptional({ example: 'Zithromax' })
  @IsOptional()
  @IsString()
  brandName?: string;

  @ApiProperty({ example: '500mg' })
  @IsString()
  strength!: string;

  @ApiProperty({ enum: DOSAGE_FORMS, example: 'TABLET' })
  @IsIn(DOSAGE_FORMS)
  dosageForm!: string;

  @ApiPropertyOptional({ example: 'EPHARM Ethiopia' })
  @IsOptional()
  @IsString()
  manufacturer?: string;

  @ApiPropertyOptional({ example: '6291041500888' })
  @IsOptional()
  @IsString()
  barcode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sku?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({ enum: PRESCRIPTION_CLASSES, default: 'PRESCRIPTION_ONLY' })
  @IsOptional()
  @IsIn(PRESCRIPTION_CLASSES)
  prescriptionClass?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isControlledSubstance?: boolean;

  @ApiPropertyOptional({ enum: SCHEDULE_CLASSES, default: 'NONE' })
  @IsOptional()
  @IsIn(SCHEDULE_CLASSES)
  scheduleClass?: string;

  @ApiPropertyOptional({ enum: STORAGE_CONDITIONS, default: 'ROOM_TEMP_15_25' })
  @IsOptional()
  @IsIn(STORAGE_CONDITIONS)
  storageCondition?: string;

  @ApiPropertyOptional({ example: 'EFDA-REG-2026-88' })
  @IsOptional()
  @IsString()
  efdaRegistrationRef?: string;

  @ApiPropertyOptional({ default: 'Tablet' })
  @IsOptional()
  @IsString()
  baseUnit?: string;

  @ApiPropertyOptional({ example: 'Strip' })
  @IsOptional()
  @IsString()
  packUnit?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  unitsPerPack?: number;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  stripsPerBox?: number;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  unitsPerStrip?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  allowLooseDispensing?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  boxPriceEtb?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  stripPriceEtb?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  unitPriceEtb?: number;

  @ApiProperty({ example: 280.5 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  sellingPriceEtb!: number;

  @ApiPropertyOptional({ default: 'EXEMPT_0' })
  @IsOptional()
  @IsString()
  taxCode?: string;

  @ApiPropertyOptional({ default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  reorderLevel?: number;
}

export class UpdateMedicineDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  brandName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  sellingPriceEtb?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  taxCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  reorderLevel?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateCategoryDto {
  @ApiProperty({ example: 'CARDIOVASCULAR' })
  @IsString()
  @MinLength(2)
  code!: string;

  @ApiProperty({ example: 'Cardiovascular Agents' })
  @IsString()
  @MinLength(2)
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;
}
