import { ClientProxyFactory, Transport, type ClientProxy } from '@nestjs/microservices';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { signingSerializer } from '@remcheck/common';
import { P } from '@remcheck/contracts';
import { bootStack, type Stack } from './harness.js';

describe('messages between the services', () => {
  let stack: Stack;
  let itAdmin: { userId: string; employeeId: string };

  const clientWith = (serializer?: ReturnType<typeof signingSerializer>): ClientProxy =>
    ClientProxyFactory.create({
      transport: Transport.TCP,
      options: { host: '127.0.0.1', port: Number(process.env.AUTH_TCP_PORT), serializer },
    });

  const listAccounts = (client: ClientProxy) =>
    new Promise((resolve, reject) => {
      client
        .send(P.ACCOUNTS_LIST, { actor: { ...itAdmin, role: 'IT_ADMIN' }, data: {} })
        .subscribe({ next: resolve, error: reject });
    });

  // A refused message is answered as one no service handles.
  const refused = /no matching message handler/;

  beforeAll(async () => {
    stack = await bootStack();
  });

  afterAll(async () => {
    await stack?.close();
  });

  beforeEach(async () => {
    await stack.reset();
    itAdmin = await stack.createUser({ email: 'it@remcheck.test', role: 'IT_ADMIN' });
  });

  it('refuses a caller that does not sign with the internal key', async () => {
    const forger = clientWith();
    const wrongKey = clientWith(signingSerializer('w'.repeat(40)));
    try {
      await expect(listAccounts(forger)).rejects.toMatch(refused);
      await expect(listAccounts(wrongKey)).rejects.toMatch(refused);
    } finally {
      await forger.close();
      await wrongKey.close();
    }
  });

  it('answers a caller that signs with the internal key', async () => {
    const gateway = clientWith(signingSerializer(process.env.INTERNAL_KEY!));
    try {
      await expect(listAccounts(gateway)).resolves.toMatchObject({ total: 1 });
    } finally {
      await gateway.close();
    }
  });
});
