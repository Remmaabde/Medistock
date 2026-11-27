import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { createServiceLogger } from '@medistock/observability';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ExpiryWatcherService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = createServiceLogger('inventory-service');
  private timer?: NodeJS.Timeout;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    if (process.env.NODE_ENV === 'test') return;
    // Initial check 15s after boot, then every 12 hours
    setTimeout(() => void this.scanExpiredBatches(), 15_000);
    this.timer = setInterval(() => void this.scanExpiredBatches(), 12 * 60 * 60 * 1000);
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async scanExpiredBatches() {
    try {
      const updated = await this.prisma.$executeRaw`
        UPDATE batches
        SET status = 'EXPIRED', updated_at = NOW()
        WHERE status = 'ACTIVE'
          AND expiry_date <= (NOW() AT TIME ZONE 'Africa/Addis_Ababa')::date
      `;
      if (Number(updated) > 0) {
        this.logger.warn(`Auto-flagged ${updated} expired batch(es) as EXPIRED`);
      }
    } catch (err) {
      this.logger.error('Expiry watcher scan failed', {
        meta: { error: err instanceof Error ? err.message : String(err) },
      });
    }
  }
}
