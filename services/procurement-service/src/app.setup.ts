import { INestApplication, ValidationPipe } from '@nestjs/common';

export function configureProcurementApp(app: INestApplication) {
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
}
