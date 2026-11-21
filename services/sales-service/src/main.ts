import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { createServiceLogger } from '@medistock/observability';
import { AppModule } from './app.module';
import { configureSalesApp } from './app.setup';

async function bootstrap() {
  const logger = createServiceLogger('sales-service');
  const app = await NestFactory.create(AppModule);
  configureSalesApp(app);

  const swaggerConfig = new DocumentBuilder()
    .setTitle('MediStock Sales & POS Service')
    .setDescription('POS Checkout Saga, ETB Receipts & Returns API')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, swaggerConfig));

  const port = Number(process.env.PORT || 3006);
  await app.listen(port);
  logger.info(`sales-service listening on http://localhost:${port}`);
}

bootstrap();
