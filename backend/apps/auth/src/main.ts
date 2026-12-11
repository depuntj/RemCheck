import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { Transport, type MicroserviceOptions } from '@nestjs/microservices';
import { internalKey, intEnv, verifyingDeserializer } from '@remcheck/common';
import { AuthModule } from './auth.module.js';

const app = await NestFactory.createMicroservice<MicroserviceOptions>(AuthModule, {
  transport: Transport.TCP,
  options: {
    host: '0.0.0.0',
    port: intEnv('AUTH_TCP_PORT', 4001),
    deserializer: verifyingDeserializer(internalKey()),
  },
});
app.enableShutdownHooks();
await app.listen();
