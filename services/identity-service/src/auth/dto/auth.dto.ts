import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  MinLength,
} from 'class-validator';
import { SYSTEM_ROLES } from '@medistock/contracts';

export class RegisterOwnerDto {
  @ApiProperty({ example: 'abebe@selampharmacy.et' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'Abebe Bikila' })
  @IsString()
  @MinLength(2)
  fullName!: string;

  @ApiPropertyOptional({ example: '+251911223344' })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiProperty({ minLength: 8, example: 'StrongPass123!' })
  @IsString()
  @MinLength(8)
  password!: string;

  @ApiPropertyOptional({ enum: ['EMAIL', 'PHONE'], default: 'EMAIL' })
  @IsOptional()
  @IsIn(['EMAIL', 'PHONE'])
  otpChannel?: 'EMAIL' | 'PHONE';

  @ApiPropertyOptional({ description: 'Optional existing tenant UUID from Tenant Service' })
  @IsOptional()
  @IsUUID()
  tenantId?: string;
}

export class VerifyOtpDto {
  @ApiProperty({ example: 'abebe@selampharmacy.et' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: '482910' })
  @IsString()
  @Length(6, 6)
  code!: string;
}

export class ResendOtpDto {
  @ApiProperty({ example: 'abebe@selampharmacy.et' })
  @IsEmail()
  email!: string;

  @ApiPropertyOptional({ enum: ['EMAIL', 'PHONE'] })
  @IsOptional()
  @IsIn(['EMAIL', 'PHONE'])
  channel?: 'EMAIL' | 'PHONE';
}

export class LoginDto {
  @ApiProperty({ example: 'abebe@selampharmacy.et' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'StrongPass123!' })
  @IsString()
  password!: string;

  @ApiPropertyOptional({ description: 'Specific pharmacy organization to sign into' })
  @IsOptional()
  @IsUUID()
  tenantId?: string;
}

export class RefreshTokenDto {
  @ApiProperty()
  @IsString()
  @MinLength(16)
  refreshToken!: string;
}

export class SwitchContextDto {
  @ApiProperty()
  @IsUUID()
  tenantId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  branchId?: string;
}

export class CreateEmployeeDto {
  @ApiProperty({ example: 'tigist@selampharmacy.et' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'Tigist Haile' })
  @IsString()
  @MinLength(2)
  fullName!: string;

  @ApiPropertyOptional({ example: '+251911556677' })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ minLength: 8, example: 'TempPass123!' })
  @IsOptional()
  @IsString()
  @MinLength(8)
  temporaryPassword?: string;

  @ApiProperty({ enum: SYSTEM_ROLES, example: 'PHARMACIST' })
  @IsIn(SYSTEM_ROLES)
  role!: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  hasAllBranchAccess?: boolean;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  allowedBranchIds?: string[];
}

export class UpdateEmployeeDto {
  @ApiPropertyOptional({ enum: SYSTEM_ROLES })
  @IsOptional()
  @IsIn(SYSTEM_ROLES)
  role?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  hasAllBranchAccess?: boolean;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  allowedBranchIds?: string[];

  @ApiPropertyOptional({ enum: ['ACTIVE', 'SUSPENDED'] })
  @IsOptional()
  @IsIn(['ACTIVE', 'SUSPENDED'])
  status?: 'ACTIVE' | 'SUSPENDED';
}

export class ChangePasswordDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  currentPassword!: string;

  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8)
  newPassword!: string;
}

export class ForgotPasswordDto {
  @ApiProperty({ example: 'abebe@selampharmacy.et or +251911223344' })
  @IsString()
  @MinLength(3)
  identifier!: string;

  @ApiPropertyOptional({ enum: ['EMAIL', 'PHONE'] })
  @IsOptional()
  @IsIn(['EMAIL', 'PHONE'])
  channel?: 'EMAIL' | 'PHONE';
}

export class ResetPasswordDto {
  @ApiProperty({ example: 'abebe@selampharmacy.et or +251911223344' })
  @IsString()
  @MinLength(3)
  identifier!: string;

  @ApiProperty({ example: '482910' })
  @IsString()
  @Length(6, 6)
  code!: string;

  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8)
  newPassword!: string;
}
