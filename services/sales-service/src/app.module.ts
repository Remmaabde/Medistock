import { OutboxRelayService } from './outbox.relay';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { HealthController } from './health/health.controller';
import { SalesModule } from './sales/sales.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    SalesModule,
  ],
  controllers: [HealthController],
  providers: [OutboxRelayService],
})
export class AppModule {}
