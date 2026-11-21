import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { createServiceLogger } from '@medistock/observability';
import { AppModule } from './app.module';
import { configureTenantApp } from './app.setup';

async function bootstrap() {
  const logger = createServiceLogger('tenant-service');
  const app = await NestFactory.create(AppModule);
  configureTenantApp(app);

  const swaggerConfig = new DocumentBuilder()
    .setTitle('MediStock Tenant Service')
    .setDescription('Organizations, Ethiopian Branches, and Tax/Locale Settings API')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, swaggerConfig));

  const port = Number(process.env.PORT || 3002);
  await app.listen(port);
  logger.info(`tenant-service listening on http://localhost:${port}`);
}

bootstrap();
