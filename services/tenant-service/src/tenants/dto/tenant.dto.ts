import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  MinLength,
} from 'class-validator';
import { CALENDAR_MODES, SUPPORTED_LOCALES } from '@medistock/contracts';

export class BootstrapOrganizationDto {
  @ApiProperty({ example: 'Selam Pharmacy PLC' })
  @IsString()
  @MinLength(2)
  name!: string;

  @ApiPropertyOptional({ example: 'Selam Retail Pharmacy & Medical Supplies PLC' })
  @IsOptional()
  @IsString()
  legalName?: string;

  @ApiPropertyOptional({ example: '0012345678' })
  @IsOptional()
  @IsString()
  tinNumber?: string;

  @ApiPropertyOptional({ example: 'EFDA-AA-2026-0412' })
  @IsOptional()
  @IsString()
  efdaLicenseNumber?: string;

  @ApiPropertyOptional({ example: '+251116180000' })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ example: 'info@selampharmacy.et' })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ enum: SUPPORTED_LOCALES, default: 'en' })
  @IsOptional()
  @IsIn(SUPPORTED_LOCALES)
  defaultLocale?: string;

  @ApiPropertyOptional({ enum: CALENDAR_MODES, default: 'DUAL' })
  @IsOptional()
  @IsIn(CALENDAR_MODES)
  calendarMode?: string;

  @ApiPropertyOptional({ example: 'Bole Main Branch' })
  @IsOptional()
  @IsString()
  mainBranchName?: string;

  @ApiPropertyOptional({ example: 'Addis Ababa' })
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional({ example: 'Bole' })
  @IsOptional()
  @IsString()
  subCity?: string;
}

export class UpdateOrganizationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  legalName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  tinNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  efdaLicenseNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(SUPPORTED_LOCALES)
  defaultLocale?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(CALENDAR_MODES)
  calendarMode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  receiptFooterEn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  receiptFooterAm?: string;

  @ApiPropertyOptional({ enum: ['58mm', '80mm'] })
  @IsOptional()
  @IsIn(['58mm', '80mm'])
  receiptPaperWidth?: string;

  @ApiPropertyOptional({ example: 'http://127.0.0.1:9100/fiscal-print' })
  @IsOptional()
  @IsString()
  fiscalPrinterUrl?: string;
}

export class CreateBranchDto {
  @ApiProperty({ example: 'ADD-PIAZZA-02' })
  @IsString()
  @MinLength(2)
  code!: string;

  @ApiProperty({ example: 'Piazza Branch' })
  @IsString()
  @MinLength(2)
  name!: string;

  @ApiPropertyOptional({ example: 'Addis Ababa' })
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional({ example: 'Arada' })
  @IsOptional()
  @IsString()
  subCity?: string;

  @ApiPropertyOptional({ example: 'Woreda 01' })
  @IsOptional()
  @IsString()
  woreda?: string;

  @ApiPropertyOptional({ example: '+251111550011' })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ example: 'EFDA-AA-BR-02' })
  @IsOptional()
  @IsString()
  efdaBranchLicense?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isMainBranch?: boolean;
}

export class UpdateBranchDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  subCity?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  woreda?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateTaxConfigDto {
  @ApiProperty({ example: 'VAT_15' })
  @IsString()
  @MinLength(2)
  code!: string;

  @ApiProperty({ example: 'Standard VAT 15%' })
  @IsString()
  @MinLength(2)
  name!: string;

  @ApiProperty({ example: 15 })
  @IsNumber()
  @Min(0)
  @Max(100)
  ratePercent!: number;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}
