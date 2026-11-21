import { Body, Controller, Headers, Post, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiExcludeController } from '@nestjs/swagger';
import { IsIn, IsString } from 'class-validator';
import { ChannelDispatcherService } from '../dispatch/channel-dispatcher.service';

class DispatchOtpDto {
  @IsString()
  tenantId!: string;

  @IsIn(['EMAIL', 'PHONE'])
  channel!: 'EMAIL' | 'PHONE';

  @IsString()
  destination!: string;

  @IsString()
  code!: string;
}

@ApiExcludeController()
@Controller('api/v1/notifications/internal')
export class InternalOtpController {
  constructor(
    private readonly config: ConfigService,
    private readonly dispatcher: ChannelDispatcherService,
  ) {}

  @Post('send-otp')
  async sendOtp(
    @Body() dto: DispatchOtpDto,
    @Headers('x-internal-key') internalKey?: string,
  ) {
    const expected = this.config.get<string>('INTERNAL_SERVICE_KEY', '');
    if (!expected || internalKey !== expected) {
      throw new UnauthorizedException('Invalid internal service key');
    }

    if (dto.channel === 'EMAIL') {
      return this.dispatcher.sendEmail({
        tenantId: dto.tenantId,
        to: dto.destination,
        subject: 'Your MediStock Verification Code',
        text: `Your MediStock pharmacy verification code is: ${dto.code}. It expires in 10 minutes.`,
      });
    }

    return this.dispatcher.sendEthiopianSms({
      tenantId: dto.tenantId,
      to: dto.destination,
      message: `Your MediStock verification code is ${dto.code}. Valid for 10 minutes.`,
    });
  }
}
