import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PrismaModule } from './prisma/prisma.module';
import { HealthController } from './health/health.controller';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { ChannelDispatcherService } from './dispatch/channel-dispatcher.service';
import { EventsConsumerService } from './consumers/events-consumer.service';
import { NotificationsController } from './notifications/notifications.controller';
import { InternalOtpController } from './notifications/internal-otp.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_ACCESS_SECRET'),
      }),
    }),
    PrismaModule,
  ],
  controllers: [HealthController, NotificationsController, InternalOtpController],
  providers: [JwtAuthGuard, ChannelDispatcherService, EventsConsumerService],
})
export class AppModule {}
