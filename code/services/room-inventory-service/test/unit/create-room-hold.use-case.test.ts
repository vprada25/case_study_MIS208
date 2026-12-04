import { Money } from '@hotel-booking/shared-kernel';
import { beforeEach, describe, expect, it } from 'vitest';
import { CreateRoomHoldUseCase } from '../../src/application/create-room-hold.use-case.js';
import { KeyedLock } from '../../src/application/keyed-lock.js';
import { InMemoryInventoryCatalog } from '../../src/infrastructure/persistence/in-memory-inventory-catalog.js';
import { InMemoryRoomHoldRepository } from '../../src/infrastructure/persistence/in-memory-room-hold-repository.js';
import type { InventorySeed } from '../../src/infrastructure/persistence/inventory-seed.js';
import {
  ManualClock,
  SequentialIdGenerator,
  utcDate,
} from '../support/test-doubles.js';

/** One hotel with a single double room, so contention is easy to create. */
const SEED: InventorySeed = {
  hotels: [{ hotelId: 'HTL-TST-01', name: 'Test hotel', city: 'Test' }],
  roomTypes: [
    {
      hotelId: 'HTL-TST-01',
      roomTypeId: 'DOUBLE-STD',
      name: 'Double',
      capacity: 2,
      nightlyRate: Money.of(260_000, 'COP'),
    },
  ],
  rooms: [
    { hotelId: 'HTL-TST-01', roomTypeId: 'DOUBLE-STD', roomNumber: '301' },
  ],
};

const command = (bookingId: string, checkIn = '2027-01-15') => ({
  hotelId: 'HTL-TST-01',
  roomTypeId: 'DOUBLE-STD',
  checkIn: utcDate(checkIn),
  checkOut: utcDate('2027-01-18'),
  guests: 2,
  bookingId,
});

describe('CreateRoomHoldUseCase', () => {
  let clock: ManualClock;
  let useCase: CreateRoomHoldUseCase;

  beforeEach(() => {
    clock = new ManualClock('2027-01-01T12:00:00.000Z');
    useCase = new CreateRoomHoldUseCase(
      new InMemoryInventoryCatalog(SEED),
      new InMemoryRoomHoldRepository(),
      new KeyedLock(),
      clock,
      new SequentialIdGenerator(),
    );
  });

  it('holds a free room and fixes the price for the whole stay', async () => {
    const result = await useCase.execute(command('BKG-1'));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.roomNumber).toBe('301');
    expect(result.value.totalPrice.toJSON()).toEqual({
      amount: 780_000,
      currency: 'COP',
    });
  });

  it('never gives the last room to two concurrent requests', async () => {
    const results = await Promise.all([
      useCase.execute(command('BKG-1')),
      useCase.execute(command('BKG-2')),
    ]);

    const failures = results.filter((result) => !result.ok);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(failures).toHaveLength(1);
    expect(!failures[0]?.ok && failures[0]?.error.code).toBe(
      'ROOM_NOT_AVAILABLE',
    );
  });

  it('returns the same hold when the saga retries the same booking', async () => {
    const first = await useCase.execute(command('BKG-1'));
    const retry = await useCase.execute(command('BKG-1'));

    expect(first.ok && retry.ok).toBe(true);
    if (first.ok && retry.ok) {
      expect(retry.value.holdId).toBe(first.value.holdId);
    }
  });

  it('frees the room for others once the hold expires', async () => {
    await useCase.execute(command('BKG-1'));
    clock.advanceMinutes(10);

    const result = await useCase.execute(command('BKG-2'));
    expect(result.ok).toBe(true);
  });

  it('rejects more guests than the room type capacity', async () => {
    const result = await useCase.execute({ ...command('BKG-1'), guests: 3 });
    expect(!result.ok && result.error.code).toBe('GUESTS_EXCEED_CAPACITY');
  });

  it('rejects unknown hotels and room types', async () => {
    const noHotel = await useCase.execute({
      ...command('BKG-1'),
      hotelId: 'HTL-XXX-99',
    });
    const noType = await useCase.execute({
      ...command('BKG-1'),
      roomTypeId: 'PENTHOUSE',
    });
    expect(!noHotel.ok && noHotel.error.code).toBe('HOTEL_NOT_FOUND');
    expect(!noType.ok && noType.error.code).toBe('ROOM_TYPE_NOT_FOUND');
  });
});
