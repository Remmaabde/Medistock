import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { InventoryController } from './inventory.controller';
import { TransfersController } from './transfers.controller';
import { DisposalsController } from './disposals.controller';
import { StockCountController } from './stock-count.controller';
import { ExpiryWatcherService } from './expiry-watcher.service';
import { InventoryService } from './inventory.service';

@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('JWT_ACCESS_SECRET'),
      }),
    }),
  ],
  controllers: [InventoryController, TransfersController, DisposalsController, StockCountController],
  providers: [InventoryService, ExpiryWatcherService, JwtAuthGuard, PermissionsGuard],
})
export class InventoryModule {}
