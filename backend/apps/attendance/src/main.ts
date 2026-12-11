import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { Transport, type MicroserviceOptions } from '@nestjs/microservices';
import { internalKey, intEnv, verifyingDeserializer } from '@remcheck/common';
import { AttendanceModule } from './attendance.module.js';

const app = await NestFactory.createMicroservice<MicroserviceOptions>(AttendanceModule.register(), {
  transport: Transport.TCP,
  options: {
    host: '0.0.0.0',
    port: intEnv('ATTENDANCE_TCP_PORT', 4003),
    deserializer: verifyingDeserializer(internalKey()),
  },
});
app.enableShutdownHooks();
await app.listen();
