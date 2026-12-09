import { ValidationPipe, type INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { HttpErrorFilter } from './http/http-error.filter.js';

export function configureApp(app: INestApplication): void {
  const express = app as NestExpressApplication;
  // Runs behind nginx in Docker; needed so rate limiting sees the client IP.
  express.set('trust proxy', 1);
  app.setGlobalPrefix('api');
  app.use(cookieParser());
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  app.useGlobalFilters(new HttpErrorFilter());
  if (process.env.WEB_ORIGIN) app.enableCors({ origin: process.env.WEB_ORIGIN, credentials: true });

  const config = new DocumentBuilder()
    .setTitle('RemCheck API')
    .setDescription('Gateway for the auth, employee and attendance services')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('api/docs', app, () => SwaggerModule.createDocument(app, config));
}
