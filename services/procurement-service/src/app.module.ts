import { OutboxRelayService } from './outbox.relay';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { HealthController } from './health/health.controller';
import { ProcurementModule } from './procurement/procurement.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    ProcurementModule,
  ],
  controllers: [HealthController],
  providers: [OutboxRelayService],
})
export class AppModule {}
