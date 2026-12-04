import { Money } from '@hotel-booking/shared-kernel';
import Fastify, { type FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HttpPaymentGateway } from '../../src/infrastructure/gateways/http-payment-gateway.js';
import { HttpRoomInventoryGateway } from '../../src/infrastructure/gateways/http-room-inventory-gateway.js';
import { deterministicUuid } from '../../src/infrastructure/gateways/idempotency-keys.js';
import { JsonHttpClient } from '../../src/infrastructure/gateways/json-http-client.js';
import { utcDate } from '../support/test-doubles.js';

const fastRetries = { timeoutMs: 300, retries: 2, retryDelayMs: 5 };

const problem = (status: number, code: string) => ({
  type: `https://hotel-booking.example/problems/${code}`,
  title: 'x',
  status,
  code,
  detail: `${code} detail`,
});

/** Stub of the participants that follows their contracts. */
async function startStub(): Promise<{
  server: FastifyInstance;
  url: string;
  received: { path: string; key?: string; body?: unknown }[];
}> {
  const received: { path: string; key?: string; body?: unknown }[] = [];
  let flakyCalls = 0;
  const server = Fastify();
  server.addHook('onRequest', async (request) => {
    const key = request.headers['idempotency-key'];
    received.push({
      path: `${request.method} ${request.url}`,
      ...(typeof key === 'string' ? { key } : {}),
    });
  });
  server.post<{ Body: { bookingId: string } }>(
    '/v1/room-holds',
    async (request, reply) => {
      if (request.body.bookingId === 'BKG-FULL') {
        return reply.status(409).send(problem(409, 'ROOM_NOT_AVAILABLE'));
      }
      if (request.body.bookingId === 'BKG-FLAKY' && flakyCalls++ < 2) {
        return reply.status(503).send(problem(503, 'UNAVAILABLE'));
      }
      return reply.status(201).send({
        holdId: 'HLD-1',
        roomNumber: '305',
        totalPrice: { amount: 780_000, currency: 'COP' },
        ...request.body,
      });
    },
  );
  server.post('/v1/room-holds/HLD-SLOW/confirm', async () => {
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    return {};
  });
  server.delete('/v1/room-holds/:holdId', async (_request, reply) =>
    reply.status(204).send(),
  );
  server.post('/v1/payments', async (_request, reply) =>
    reply.status(402).send(problem(402, 'PAYMENT_DECLINED')),
  );
  server.post('/v1/payments/:paymentId/refunds', async (_request, reply) =>
    reply.status(201).send({
      refundId: 'RFD-1',
      paymentId: 'PAY-1',
      amount: { amount: 780_000, currency: 'COP' },
      createdAt: '2027-01-10T15:00:00.000Z',
    }),
  );
  const url = await server.listen({ port: 0, host: '127.0.0.1' });
  return { server, url, received };
}

describe('HTTP gateways', () => {
  let stub: Awaited<ReturnType<typeof startStub>>;
  let inventory: HttpRoomInventoryGateway;
  let payments: HttpPaymentGateway;

  beforeAll(async () => {
    stub = await startStub();
    const http = new JsonHttpClient(stub.url, fastRetries);
    inventory = new HttpRoomInventoryGateway(http);
    payments = new HttpPaymentGateway(http);
  });
  afterAll(() => stub.server.close());

  const holdRequest = (bookingId: string) => ({
    bookingId,
    hotelId: 'HTL-BOG-01',
    roomTypeId: 'DOUBLE-STD',
    checkIn: utcDate('2027-01-15'),
    checkOut: utcDate('2027-01-18'),
    guests: 2,
  });

  it('holds a room and reads the locked price', async () => {
    const hold = await inventory.holdRoom(holdRequest('BKG-1'));

    expect(hold.ok && hold.value.totalPrice.amount).toBe(780_000);
    expect(hold.ok && hold.value.roomNumber).toBe('305');
  });

  it('keeps the code of a business rejection', async () => {
    const hold = await inventory.holdRoom(holdRequest('BKG-FULL'));

    expect(!hold.ok && hold.error.code).toBe('ROOM_NOT_AVAILABLE');
  });

  it('retries a 5xx answer and then succeeds', async () => {
    const hold = await inventory.holdRoom(holdRequest('BKG-FLAKY'));

    expect(hold.ok).toBe(true);
    const attempts = stub.received.filter(
      (call) => call.path === 'POST /v1/room-holds',
    );
    expect(attempts.length).toBeGreaterThanOrEqual(3);
  });

  it('turns a timeout into DEPENDENCY_UNAVAILABLE', async () => {
    const confirmed = await inventory.confirmHold('HLD-SLOW');

    expect(!confirmed.ok && confirmed.error.code).toBe(
      'DEPENDENCY_UNAVAILABLE',
    );
  });

  it('turns an unknown 404 into DEPENDENCY_UNAVAILABLE', async () => {
    const confirmed = await inventory.confirmHold('HLD-UNKNOWN');

    expect(!confirmed.ok && confirmed.error.code).toBe(
      'DEPENDENCY_UNAVAILABLE',
    );
  });

  it('releases a hold (204 without body)', async () => {
    expect((await inventory.releaseHold('HLD-1')).ok).toBe(true);
  });

  it('charges with a deterministic Idempotency-Key', async () => {
    const charge = await payments.charge({
      bookingId: 'BKG-1',
      amount: Money.of(780_000, 'COP'),
      paymentMethod: { type: 'CARD', token: 'tok_card_declined' },
    });

    expect(!charge.ok && charge.error.code).toBe('PAYMENT_DECLINED');
    expect(stub.received.at(-1)?.key).toBe(deterministicUuid('charge:BKG-1'));
  });

  it('refunds and reads the refunded amount', async () => {
    const refund = await payments.refund('PAY-1');

    expect(refund.ok && refund.value.amount.amount).toBe(780_000);
    expect(stub.received.at(-1)?.key).toBe(deterministicUuid('refund:PAY-1'));
  });

  it('reports an unreachable service as DEPENDENCY_UNAVAILABLE', async () => {
    const offline = new HttpPaymentGateway(
      new JsonHttpClient('http://127.0.0.1:9', fastRetries),
    );

    const refund = await offline.refund('PAY-1');

    expect(!refund.ok && refund.error.code).toBe('DEPENDENCY_UNAVAILABLE');
  });
});
