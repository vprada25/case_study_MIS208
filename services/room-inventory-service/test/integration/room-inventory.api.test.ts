import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../src/app.js';
import { ManualClock, SequentialIdGenerator } from '../support/test-doubles.js';

const STAY = { checkIn: '2027-01-15', checkOut: '2027-01-18' };
const DOUBLE_ROOMS_IN_BOGOTA = 6;

describe('room-inventory-service HTTP API', () => {
  let app: FastifyInstance;
  let clock: ManualClock;

  beforeEach(() => {
    clock = new ManualClock('2027-01-01T12:00:00.000Z');
    app = buildApp({ clock, ids: new SequentialIdGenerator() });
  });
  afterEach(() => app.close());

  const availability = (query: string) =>
    app.inject({ method: 'GET', url: `/v1/rooms/availability?${query}` });

  const doubleRoomsLeft = async (): Promise<number | undefined> => {
    const response = await availability(
      `hotelId=HTL-BOG-01&checkIn=${STAY.checkIn}&checkOut=${STAY.checkOut}`,
    );
    const body = response.json<{
      roomTypes: { roomTypeId: string; availableRooms: number }[];
    }>();
    return body.roomTypes.find((type) => type.roomTypeId === 'DOUBLE-STD')
      ?.availableRooms;
  };

  const createHold = (bookingId: string, overrides: object = {}) =>
    app.inject({
      method: 'POST',
      url: '/v1/room-holds',
      payload: {
        hotelId: 'HTL-BOG-01',
        roomTypeId: 'DOUBLE-STD',
        ...STAY,
        guests: 2,
        bookingId,
        ...overrides,
      },
    });

  describe('GET /v1/rooms/availability', () => {
    it('lists room types that fit the guests, with the stay price', async () => {
      const response = await availability(
        `hotelId=HTL-BOG-01&checkIn=${STAY.checkIn}` +
          `&checkOut=${STAY.checkOut}&guests=2`,
      );

      expect(response.statusCode).toBe(200);
      expect(response.headers['cache-control']).toBe('public, max-age=5');
      const body = response.json();
      expect(body).toMatchObject({ hotelId: 'HTL-BOG-01', nights: 3 });
      expect(
        body.roomTypes.map((t: { roomTypeId: string }) => t.roomTypeId),
      ).toEqual(['DOUBLE-STD', 'SUITE-FAM']);
      expect(body.roomTypes[0]).toMatchObject({
        availableRooms: DOUBLE_ROOMS_IN_BOGOTA,
        nightlyRate: { amount: 260_000, currency: 'COP' },
        totalPrice: { amount: 780_000, currency: 'COP' },
      });
    });

    it('answers 400 with a problem document when the contract is broken', async () => {
      const response = await availability('hotelId=bogota&checkIn=tomorrow');

      expect(response.statusCode).toBe(400);
      expect(response.headers['content-type']).toContain(
        'application/problem+json',
      );
      expect(response.json()).toMatchObject({
        status: 400,
        code: 'INVALID_REQUEST',
      });
    });

    it('answers 400 when check-out is not after check-in', async () => {
      const response = await availability(
        'hotelId=HTL-BOG-01&checkIn=2027-01-18&checkOut=2027-01-15',
      );
      expect(response.statusCode).toBe(400);
      expect(response.json().code).toBe('INVALID_DATE_RANGE');
    });

    it('answers 404 for an unknown hotel', async () => {
      const response = await availability(
        `hotelId=HTL-XXX-99&checkIn=${STAY.checkIn}&checkOut=${STAY.checkOut}`,
      );
      expect(response.statusCode).toBe(404);
      expect(response.json().code).toBe('HOTEL_NOT_FOUND');
    });
  });

  describe('room hold lifecycle', () => {
    it('holds a room, reducing availability, with a 10 minute expiry', async () => {
      const response = await createHold('BKG-1');

      expect(response.statusCode).toBe(201);
      expect(response.json()).toEqual({
        holdId: 'HLD-1',
        bookingId: 'BKG-1',
        hotelId: 'HTL-BOG-01',
        roomNumber: '301',
        checkIn: STAY.checkIn,
        checkOut: STAY.checkOut,
        totalPrice: { amount: 780_000, currency: 'COP' },
        status: 'HELD',
        expiresAt: '2027-01-01T12:10:00.000Z',
      });
      expect(await doubleRoomsLeft()).toBe(DOUBLE_ROOMS_IN_BOGOTA - 1);
    });

    it('confirms a hold so it no longer expires', async () => {
      await createHold('BKG-1');
      const confirm = await app.inject({
        method: 'POST',
        url: '/v1/room-holds/HLD-1/confirm',
      });

      expect(confirm.statusCode).toBe(200);
      expect(confirm.json().status).toBe('CONFIRMED');
      clock.advanceMinutes(60);
      expect(await doubleRoomsLeft()).toBe(DOUBLE_ROOMS_IN_BOGOTA - 1);
    });

    it('refuses to confirm an expired hold and frees the room', async () => {
      await createHold('BKG-1');
      clock.advanceMinutes(11);

      const confirm = await app.inject({
        method: 'POST',
        url: '/v1/room-holds/HLD-1/confirm',
      });
      expect(confirm.statusCode).toBe(409);
      expect(confirm.json().code).toBe('HOLD_NOT_ACTIVE');
      expect(await doubleRoomsLeft()).toBe(DOUBLE_ROOMS_IN_BOGOTA);
    });

    it('releases a hold idempotently (saga compensation)', async () => {
      await createHold('BKG-1');
      const release = () =>
        app.inject({ method: 'DELETE', url: '/v1/room-holds/HLD-1' });

      expect((await release()).statusCode).toBe(204);
      expect((await release()).statusCode).toBe(204);
      expect(await doubleRoomsLeft()).toBe(DOUBLE_ROOMS_IN_BOGOTA);
    });

    it('answers 409 when every room of the type is taken', async () => {
      for (let n = 1; n <= DOUBLE_ROOMS_IN_BOGOTA; n += 1) {
        expect((await createHold(`BKG-${n}`)).statusCode).toBe(201);
      }

      const response = await createHold('BKG-99');
      expect(response.statusCode).toBe(409);
      expect(response.json()).toMatchObject({
        type: 'https://hotel-booking.example/problems/room-not-available',
        code: 'ROOM_NOT_AVAILABLE',
        detail: 'No DOUBLE-STD room is free between 2027-01-15 and 2027-01-18.',
      });
    });

    it('answers 400 when guests exceed the room capacity', async () => {
      const response = await createHold('BKG-1', { guests: 3 });
      expect(response.statusCode).toBe(400);
      expect(response.json().code).toBe('GUESTS_EXCEED_CAPACITY');
    });

    it('answers 404 for an unknown hold', async () => {
      const response = await app.inject({
        method: 'DELETE',
        url: '/v1/room-holds/HLD-404',
      });
      expect(response.statusCode).toBe(404);
      expect(response.json().code).toBe('HOLD_NOT_FOUND');
    });
  });
});

describe('contract publication', () => {
  it('serves the OpenAPI contract through Swagger UI', async () => {
    const app = buildApp({ docs: true });
    const response = await app.inject({ method: 'GET', url: '/docs/json' });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      openapi: '3.1.0',
      info: { title: 'Room Inventory Service API' },
    });
    await app.close();
  });
});
