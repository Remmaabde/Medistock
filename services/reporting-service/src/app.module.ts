import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PrismaModule } from './prisma/prisma.module';
import { HealthController } from './health/health.controller';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { PermissionsGuard } from './auth/permissions.guard';
import { ReportingConsumerService } from './consumers/reporting-consumer.service';
import { ReportsController } from './reports/reports.controller';
import { AiAssistantController } from './ai/ai-assistant.controller';
import { AiAssistantService } from './ai/ai-assistant.service';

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
  controllers: [HealthController, ReportsController, AiAssistantController],
  providers: [JwtAuthGuard, PermissionsGuard, ReportingConsumerService, AiAssistantService],
})
export class AppModule {}
