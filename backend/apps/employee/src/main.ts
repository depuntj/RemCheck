import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { Transport, type MicroserviceOptions } from '@nestjs/microservices';
import { internalKey, intEnv, verifyingDeserializer } from '@remcheck/common';
import { EmployeeModule } from './employee.module.js';

const app = await NestFactory.createMicroservice<MicroserviceOptions>(EmployeeModule, {
  transport: Transport.TCP,
  options: {
    host: '0.0.0.0',
    port: intEnv('EMPLOYEE_TCP_PORT', 4002),
    deserializer: verifyingDeserializer(internalKey()),
  },
});
app.enableShutdownHooks();
await app.listen();
