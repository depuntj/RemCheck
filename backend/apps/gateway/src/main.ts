import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { intEnv } from '@remcheck/common';
import { configureApp } from './app.setup.js';
import { GatewayModule } from './gateway.module.js';

const app = await NestFactory.create(GatewayModule);
configureApp(app);
app.enableShutdownHooks();
await app.listen(intEnv('GATEWAY_PORT', 3000), '0.0.0.0');
