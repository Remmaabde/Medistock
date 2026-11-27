import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { PaymentsController } from '../payments/payments.controller';
import { PaymentsService } from '../payments/payments.service';
import { PrescriptionsController } from '../prescriptions/prescriptions.controller';
import { ClaimsEfdaController } from './claims-efda.controller';
import { SalesController } from './sales.controller';
import { SalesService } from './sales.service';

@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_ACCESS_SECRET'),
      }),
    }),
  ],
  controllers: [
    ClaimsEfdaController,
    PrescriptionsController,
    PaymentsController,
    SalesController,
  ],
  providers: [SalesService, PaymentsService, JwtAuthGuard, PermissionsGuard],
})
export class SalesModule {}
