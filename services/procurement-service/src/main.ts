import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { createServiceLogger } from '@medistock/observability';
import { AppModule } from './app.module';
import { configureProcurementApp } from './app.setup';

async function bootstrap() {
  const logger = createServiceLogger('procurement-service');
  const app = await NestFactory.create(AppModule);
  configureProcurementApp(app);

  const swaggerConfig = new DocumentBuilder()
    .setTitle('MediStock Procurement Service')
    .setDescription('Suppliers, Purchase Orders & Atomic GRN Goods Receiving API')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, swaggerConfig));

  const port = Number(process.env.PORT || 3005);
  await app.listen(port);
  logger.info(`procurement-service listening on http://localhost:${port}`);
}

bootstrap();
