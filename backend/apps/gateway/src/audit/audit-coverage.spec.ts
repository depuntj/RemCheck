import 'reflect-metadata';
import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants.js';
import { describe, expect, it } from 'vitest';
import { GatewayModule } from '../gateway.module.js';
import { AUDIT } from './audit.js';

type Handler = (...args: unknown[]) => unknown;

const controllers = Reflect.getMetadata('controllers', GatewayModule) as (new () => object)[];

const changingRoutes = controllers.flatMap((controller) =>
  Object.getOwnPropertyNames(controller.prototype).flatMap((name) => {
    const handler = (controller.prototype as Record<string, Handler>)[name];
    const method = Reflect.getMetadata(METHOD_METADATA, handler) as RequestMethod | undefined;
    if (method === undefined || method === RequestMethod.GET) return [];
    const path = Reflect.getMetadata(PATH_METADATA, handler) as string;
    return [{ route: `${controller.name}.${name} ${path}`, handler }];
  }),
);

describe('audit coverage', () => {
  it('finds the changing routes', () => {
    expect(changingRoutes.length).toBeGreaterThan(30);
  });

  it('gives every changing route an audit action, or opts it out on purpose', () => {
    const untagged = changingRoutes
      .filter(({ handler }) => Reflect.getMetadata(AUDIT, handler) === undefined)
      .map(({ route }) => route);
    expect(untagged).toEqual([]);
  });
});
