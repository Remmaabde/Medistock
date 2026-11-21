import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString } from 'class-validator';
import { JwtAuthGuard, NotificationRequest } from '../auth/jwt-auth.guard';
import { PrismaService } from '../prisma/prisma.service';
import { ChannelDispatcherService } from '../dispatch/channel-dispatcher.service';

class TestChannelDto {
  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsString()
  message!: string;
}

@ApiTags('Notifications')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('api/v1/notifications')
export class NotificationsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly dispatcher: ChannelDispatcherService,
  ) {}

  @Get()
  list(@Req() req: NotificationRequest) {
    return this.prisma.withTenantRls(req.user.tenantId, (tx) =>
      tx.notification.findMany({
        where: { tenantId: req.user.tenantId },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    );
  }

  @Get('delivery-logs')
  deliveryLogs(@Req() req: NotificationRequest) {
    return this.prisma.withTenantRls(req.user.tenantId, (tx) =>
      tx.deliveryLog.findMany({
        where: { tenantId: req.user.tenantId },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    );
  }

  @Patch(':id/read')
  markRead(@Param('id', ParseUUIDPipe) id: string, @Req() req: NotificationRequest) {
    return this.prisma.withTenantRls(req.user.tenantId, (tx) =>
      tx.notification.updateMany({
        where: { id, tenantId: req.user.tenantId },
        data: { isRead: true },
      }),
    );
  }

  @Post('test-dispatch')
  async testDispatch(@Body() dto: TestChannelDto, @Req() req: NotificationRequest) {
    const results: Record<string, unknown> = {};
    if (dto.email) {
      results.email = await this.dispatcher.sendEmail({
        tenantId: req.user.tenantId,
        to: dto.email,
        subject: 'MediStock Notification Test',
        text: dto.message,
      });
    }
    if (dto.phone) {
      results.sms = await this.dispatcher.sendEthiopianSms({
        tenantId: req.user.tenantId,
        to: dto.phone,
        message: dto.message,
      });
    }
    return results;
  }
}
