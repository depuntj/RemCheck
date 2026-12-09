import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { Transport, type MicroserviceOptions } from '@nestjs/microservices';
import { intEnv } from '@remcheck/common';
import { AuthModule } from './auth.module.js';

const app = await NestFactory.createMicroservice<MicroserviceOptions>(AuthModule, {
  transport: Transport.TCP,
  options: { host: '0.0.0.0', port: intEnv('AUTH_TCP_PORT', 4001) },
});
app.enableShutdownHooks();
await app.listen();
