import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEmail, IsIn, IsNumber, IsOptional, IsString, IsUUID, Min } from 'class-validator';

export class InitiatePaymentDto {
  @ApiProperty()
  @IsUUID()
  branchId!: string;

  @ApiProperty({ enum: ['CHAPA', 'TELEBIRR_DIRECT'] })
  @IsIn(['CHAPA', 'TELEBIRR_DIRECT'])
  provider!: 'CHAPA' | 'TELEBIRR_DIRECT';

  @ApiProperty({ example: 450 })
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  amountEtb!: number;

  @ApiPropertyOptional({ example: 'patient@pharmacy.et' })
  @IsOptional()
  @IsEmail()
  customerEmail?: string;

  @ApiPropertyOptional({ example: 'Abebe' })
  @IsOptional()
  @IsString()
  customerName?: string;

  @ApiPropertyOptional({ example: '0911223344' })
  @IsOptional()
  @IsString()
  customerPhone?: string;
}
