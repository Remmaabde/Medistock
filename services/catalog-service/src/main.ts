import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { createServiceLogger } from '@medistock/observability';
import { AppModule } from './app.module';

async function bootstrap() {
  const logger = createServiceLogger('catalog-service');
  const app = await NestFactory.create(AppModule);

  app.enableShutdownHooks();
  app.enableCors({
    origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle('MediStock Medicine Catalog Service')
    .setDescription('Ethiopian & Tenant-Isolated Pharmaceutical Catalog API')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, swaggerConfig));

  const port = Number(process.env.PORT || 3003);
  await app.listen(port);
  logger.info(`catalog-service listening on http://localhost:${port}`);
}

bootstrap();
