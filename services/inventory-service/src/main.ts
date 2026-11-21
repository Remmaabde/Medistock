import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { createServiceLogger } from '@medistock/observability';
import { AppModule } from './app.module';
import { configureInventoryApp } from './app.setup';

async function bootstrap() {
  const logger = createServiceLogger('inventory-service');
  const app = await NestFactory.create(AppModule);
  configureInventoryApp(app);

  const swaggerConfig = new DocumentBuilder()
    .setTitle('MediStock Inventory & FEFO Service')
    .setDescription('Batch Management, FEFO Allocation, Stock Ledger & Recalls API')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, swaggerConfig));

  const port = Number(process.env.PORT || 3004);
  await app.listen(port);
  logger.info(`inventory-service listening on http://localhost:${port}`);
}

bootstrap();
