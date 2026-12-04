import { Money } from '@hotel-booking/shared-kernel';
import { describe, expect, it } from 'vitest';
import { IllegalBookingTransitionError } from '../../src/domain/booking-errors.js';
import { Booking } from '../../src/domain/booking.js';
import { utcDate } from '../support/test-doubles.js';

const now = new Date('2027-01-10T15:00:00.000Z');

function pendingBooking(): Booking {
  const created = Booking.create(
    {
      bookingId: 'BKG-20270115-0001',
      hotelId: 'HTL-BOG-01',
      roomTypeId: 'DOUBLE-STD',
      checkIn: utcDate('2027-01-15'),
      checkOut: utcDate('2027-01-18'),
      guests: 2,
      customer: { fullName: 'Ana Gómez', email: 'Ana.Gomez@example.com' },
    },
    now,
  );
  if (!created.ok) throw created.error;
  return created.value;
}

function confirmedBooking(): Booking {
  const booking = pendingBooking();
  booking.assignRoom({
    holdId: 'HLD-1',
    roomNumber: '305',
    totalPrice: Money.of(780_000, 'COP'),
  });
  booking.confirm('PAY-1');
  return booking;
}

describe('Booking', () => {
  it('starts PENDING with a normalised customer', () => {
    const booking = pendingBooking();

    expect(booking.status).toBe('PENDING');
    expect(booking.customer.email).toBe('ana.gomez@example.com');
  });

  it('accepts a check-in today even if the day already started', () => {
    const created = Booking.create(
      {
        bookingId: 'BKG-20270110-0001',
        hotelId: 'HTL-BOG-01',
        roomTypeId: 'DOUBLE-STD',
        checkIn: utcDate('2027-01-10'),
        checkOut: utcDate('2027-01-11'),
        guests: 1,
        customer: { fullName: 'Ana Gómez', email: 'ana@example.com' },
      },
      now,
    );

    expect(created.ok).toBe(true);
  });

  it('rejects an invalid customer e-mail', () => {
    const created = Booking.create(
      {
        bookingId: 'BKG-20270115-0001',
        hotelId: 'HTL-BOG-01',
        roomTypeId: 'DOUBLE-STD',
        checkIn: utcDate('2027-01-15'),
        checkOut: utcDate('2027-01-18'),
        guests: 2,
        customer: { fullName: 'Ana Gómez', email: 'not-an-email' },
      },
      now,
    );

    expect(!created.ok && created.error.code).toBe('INVALID_REQUEST');
  });

  it('is confirmed only with a room and a payment', () => {
    const booking = pendingBooking();

    expect(() => booking.confirm('PAY-1')).toThrow(
      IllegalBookingTransitionError,
    );
    expect(confirmedBooking().status).toBe('CONFIRMED');
  });

  it('does not allow a transition out of a final status', () => {
    const booking = pendingBooking();
    booking.markFailed('PAYMENT_DECLINED');

    expect(() => booking.confirm('PAY-1')).toThrow(
      IllegalBookingTransitionError,
    );
    expect(booking.failureReason).toBe('PAYMENT_DECLINED');
  });

  it('refunds in full up to exactly 48 hours before check-in', () => {
    const booking = confirmedBooking();

    expect(booking.isRefundable(new Date('2027-01-13T00:00:00Z'))).toBe(true);
    expect(booking.isRefundable(new Date('2027-01-13T00:00:01Z'))).toBe(false);
  });

  it('cancels a CONFIRMED booking before check-in', () => {
    const booking = confirmedBooking();

    const result = booking.cancel(now, 'Change of plans');

    expect(result.ok).toBe(true);
    expect(booking.status).toBe('CANCELLED');
    expect(booking.cancellationReason).toBe('Change of plans');
  });

  it('cannot be cancelled once check-in started or if not CONFIRMED', () => {
    const atCheckIn = new Date('2027-01-15T00:00:00Z');

    expect(confirmedBooking().cancel(atCheckIn).ok).toBe(false);
    expect(pendingBooking().cancel(now).ok).toBe(false);
  });

  it('describes the confirmation as an event', () => {
    const event = confirmedBooking().toConfirmedEvent('evt-1', now);

    expect(event).toMatchObject({
      eventName: 'BookingConfirmed',
      payload: {
        bookingId: 'BKG-20270115-0001',
        roomNumber: '305',
        nights: 3,
        totalPrice: { amount: 780_000, currency: 'COP' },
        paymentId: 'PAY-1',
      },
    });
  });
});
