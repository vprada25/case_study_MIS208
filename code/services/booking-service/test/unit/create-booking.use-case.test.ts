import { InMemoryEventBus } from '@hotel-booking/shared-kernel';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  CreateBookingUseCase,
  type CreateBookingCommand,
} from '../../src/application/create-booking.use-case.js';
import { InMemoryBookingRepository } from '../../src/infrastructure/persistence/in-memory-booking-repository.js';
import {
  fail,
  FakeInventory,
  FakePayments,
  ManualClock,
  rejected,
  SequentialIdGenerator,
  unavailable,
  utcDate,
} from '../support/test-doubles.js';

const command: CreateBookingCommand = {
  hotelId: 'HTL-BOG-01',
  roomTypeId: 'DOUBLE-STD',
  checkIn: utcDate('2027-01-15'),
  checkOut: utcDate('2027-01-18'),
  guests: 2,
  customer: { fullName: 'Ana Gómez', email: 'ana.gomez@example.com' },
  paymentMethod: { type: 'CARD', token: 'tok_visa_approved' },
};
const BOOKING_ID = 'BKG-20270115-0001';

describe('CreateBookingUseCase (saga)', () => {
  let bookings: InMemoryBookingRepository;
  let inventory: FakeInventory;
  let payments: FakePayments;
  let eventBus: InMemoryEventBus;
  let createBooking: CreateBookingUseCase;

  beforeEach(() => {
    bookings = new InMemoryBookingRepository();
    inventory = new FakeInventory();
    payments = new FakePayments();
    eventBus = new InMemoryEventBus();
    createBooking = new CreateBookingUseCase(
      bookings,
      inventory,
      payments,
      eventBus,
      new ManualClock(),
      new SequentialIdGenerator(),
    );
  });

  const statusOf = async (): Promise<string | undefined> =>
    (await bookings.findById(BOOKING_ID))?.status;

  it('holds, charges, confirms and announces the booking', async () => {
    const result = await createBooking.execute(command);

    expect(result.ok && result.value.status).toBe('CONFIRMED');
    expect(inventory.calls).toEqual([`hold:${BOOKING_ID}`, 'confirm:HLD-1']);
    expect(payments.calls).toEqual([`charge:${BOOKING_ID}:780000`]);
    expect(eventBus.publishedEvents().map((e) => e.eventName)).toEqual([
      'BookingConfirmed',
    ]);
  });

  it('fails without compensations when no room is available', async () => {
    inventory.onHold = fail(rejected('ROOM_NOT_AVAILABLE'));

    const result = await createBooking.execute(command);

    expect(!result.ok && result.error.code).toBe('ROOM_NOT_AVAILABLE');
    expect(!result.ok && result.error.bookingId).toBe(BOOKING_ID);
    expect(payments.calls).toEqual([]);
    expect(await statusOf()).toBe('FAILED');
  });

  it('releases the room when the payment is declined', async () => {
    payments.onCharge = fail(rejected('PAYMENT_DECLINED'));

    const result = await createBooking.execute(command);

    expect(!result.ok && result.error.code).toBe('PAYMENT_DECLINED');
    expect(inventory.calls).toEqual([`hold:${BOOKING_ID}`, 'release:HLD-1']);
    expect(await statusOf()).toBe('FAILED');
    expect(eventBus.publishedEvents()).toMatchObject([
      {
        eventName: 'BookingFailed',
        payload: { bookingId: BOOKING_ID, reason: 'PAYMENT_DECLINED' },
      },
    ]);
  });

  it('refunds and releases when the hold cannot be confirmed', async () => {
    inventory.onConfirm = fail(rejected('HOLD_NOT_ACTIVE'));

    const result = await createBooking.execute(command);

    expect(!result.ok && result.error.code).toBe('HOLD_NOT_ACTIVE');
    expect(payments.calls).toEqual([
      `charge:${BOOKING_ID}:780000`,
      'refund:PAY-1',
    ]);
    expect(inventory.calls).toContain('release:HLD-1');
    expect(await statusOf()).toBe('FAILED');
  });

  it('leaves the booking PENDING when the refund cannot be made', async () => {
    inventory.onConfirm = fail(unavailable());
    payments.onRefund = fail(unavailable());

    const result = await createBooking.execute(command);

    expect(!result.ok && result.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(await statusOf()).toBe('PENDING');
    expect((await bookings.findById(BOOKING_ID))?.paymentId).toBe('PAY-1');
  });

  it('answers DEPENDENCY_UNAVAILABLE if the inventory is down', async () => {
    inventory.onHold = fail(unavailable());

    const result = await createBooking.execute(command);

    expect(!result.ok && result.error.code).toBe('DEPENDENCY_UNAVAILABLE');
    expect(await statusOf()).toBe('FAILED');
  });

  it('rejects an invalid stay before calling any service', async () => {
    const result = await createBooking.execute({
      ...command,
      checkOut: command.checkIn,
    });

    expect(!result.ok && result.error.code).toBe('INVALID_DATE_RANGE');
    expect(inventory.calls).toEqual([]);
  });
});
