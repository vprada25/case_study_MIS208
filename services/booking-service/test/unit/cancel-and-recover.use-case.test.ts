import { InMemoryEventBus } from '@hotel-booking/shared-kernel';
import { beforeEach, describe, expect, it } from 'vitest';
import { CancelBookingUseCase } from '../../src/application/cancel-booking.use-case.js';
import { CreateBookingUseCase } from '../../src/application/create-booking.use-case.js';
import { RecoverPendingBookingsUseCase } from '../../src/application/recover-pending-bookings.use-case.js';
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

const command = {
  hotelId: 'HTL-BOG-01',
  roomTypeId: 'DOUBLE-STD',
  checkIn: utcDate('2027-01-15'),
  checkOut: utcDate('2027-01-18'),
  guests: 2,
  customer: { fullName: 'Ana Gómez', email: 'ana.gomez@example.com' },
  paymentMethod: { type: 'CARD', token: 'tok_visa_approved' },
} as const;
const BOOKING_ID = 'BKG-20270115-0001';

describe('cancellation and recovery', () => {
  let bookings: InMemoryBookingRepository;
  let inventory: FakeInventory;
  let payments: FakePayments;
  let eventBus: InMemoryEventBus;
  let clock: ManualClock;
  let createBooking: CreateBookingUseCase;
  let cancelBooking: CancelBookingUseCase;
  let recover: RecoverPendingBookingsUseCase;

  beforeEach(() => {
    bookings = new InMemoryBookingRepository();
    inventory = new FakeInventory();
    payments = new FakePayments();
    eventBus = new InMemoryEventBus();
    clock = new ManualClock('2027-01-10T15:00:00.000Z');
    const ids = new SequentialIdGenerator();
    const deps = [bookings, inventory, payments, eventBus, clock, ids] as const;
    createBooking = new CreateBookingUseCase(...deps);
    cancelBooking = new CancelBookingUseCase(...deps);
    recover = new RecoverPendingBookingsUseCase(...deps);
  });

  describe('CancelBookingUseCase', () => {
    beforeEach(async () => {
      await createBooking.execute(command);
      inventory.calls.length = 0;
      payments.calls.length = 0;
    });

    it('releases the room and refunds 48 hours or more ahead', async () => {
      const result = await cancelBooking.execute({
        bookingId: BOOKING_ID,
        reason: 'Change of plans',
      });

      expect(result.ok && result.value.status).toBe('CANCELLED');
      expect(inventory.calls).toEqual(['release:HLD-1']);
      expect(payments.calls).toEqual(['refund:PAY-1']);
      expect(eventBus.publishedEvents().at(-1)).toMatchObject({
        eventName: 'BookingCancelled',
        payload: { refunded: true, reason: 'Change of plans' },
      });
    });

    it('does not refund a late cancellation', async () => {
      clock.set('2027-01-14T10:00:00.000Z');

      const result = await cancelBooking.execute({ bookingId: BOOKING_ID });

      expect(result.ok).toBe(true);
      expect(payments.calls).toEqual([]);
      expect(eventBus.publishedEvents().at(-1)).toMatchObject({
        payload: { refunded: false, refundAmount: null },
      });
    });

    it('keeps the booking CONFIRMED if the refund fails', async () => {
      payments.onRefund = fail(unavailable());

      const result = await cancelBooking.execute({ bookingId: BOOKING_ID });

      expect(!result.ok && result.error.code).toBe('DEPENDENCY_UNAVAILABLE');
      expect((await bookings.findById(BOOKING_ID))?.status).toBe('CONFIRMED');
    });

    it('rejects cancelling twice and unknown bookings', async () => {
      await cancelBooking.execute({ bookingId: BOOKING_ID });

      const twice = await cancelBooking.execute({ bookingId: BOOKING_ID });
      const unknown = await cancelBooking.execute({ bookingId: 'BKG-X' });

      expect(!twice.ok && twice.error.code).toBe('BOOKING_NOT_CANCELLABLE');
      expect(!unknown.ok && unknown.error.code).toBe('BOOKING_NOT_FOUND');
    });
  });

  describe('RecoverPendingBookingsUseCase', () => {
    const leaveStuckAfterCharge = async (): Promise<void> => {
      inventory.onConfirm = fail(unavailable());
      payments.onRefund = fail(unavailable());
      await createBooking.execute(command);
      inventory.calls.length = 0;
      payments.calls.length = 0;
    };

    it('ignores bookings younger than the hold TTL', async () => {
      await leaveStuckAfterCharge();
      clock.advanceMinutes(9);

      expect(await recover.execute()).toBe(0);
    });

    it('confirms forward if the hold was in fact confirmed', async () => {
      await leaveStuckAfterCharge();
      inventory.onConfirm = new FakeInventory().onConfirm;
      clock.advanceMinutes(11);

      expect(await recover.execute()).toBe(1);
      expect((await bookings.findById(BOOKING_ID))?.status).toBe('CONFIRMED');
      expect(eventBus.publishedEvents().at(-1)?.eventName).toBe(
        'BookingConfirmed',
      );
    });

    it('refunds and fails the booking if the hold expired', async () => {
      await leaveStuckAfterCharge();
      inventory.onConfirm = fail(rejected('HOLD_NOT_ACTIVE'));
      payments.onRefund = new FakePayments().onRefund;
      clock.advanceMinutes(11);

      expect(await recover.execute()).toBe(1);
      expect(payments.calls).toEqual(['refund:PAY-1']);
      expect(inventory.calls).toContain('release:HLD-1');
      const booking = await bookings.findById(BOOKING_ID);
      expect(booking?.status).toBe('FAILED');
      expect(booking?.failureReason).toBe('SAGA_TIMEOUT');
      expect(eventBus.publishedEvents().at(-1)?.eventName).toBe(
        'BookingFailed',
      );
    });

    it('retries later while payments is still unavailable', async () => {
      await leaveStuckAfterCharge();
      inventory.onConfirm = fail(rejected('HOLD_NOT_ACTIVE'));
      clock.advanceMinutes(11);

      expect(await recover.execute()).toBe(0);
      expect((await bookings.findById(BOOKING_ID))?.status).toBe('PENDING');
    });
  });
});
