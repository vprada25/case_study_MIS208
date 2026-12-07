'use server';

import { redirect } from 'next/navigation';
import { problemMessage } from '../domain/booking';
import {
  cancelBooking,
  createBooking,
} from '../infrastructure/gateway/gateway-client';

export interface BookingFormState {
  readonly error?: string;
  readonly correlationId?: string;
}

const text = (form: FormData, name: string): string =>
  String(form.get(name) ?? '').trim();

/**
 * Sends the booking to the gateway. The idempotency key was generated when
 * the form was rendered, so a double click or a retry after a network
 * error never creates a second booking or a second charge.
 */
export async function submitBooking(
  _previous: BookingFormState,
  form: FormData,
): Promise<BookingFormState> {
  const result = await createBooking(
    {
      hotelId: text(form, 'hotelId'),
      roomTypeId: text(form, 'roomTypeId'),
      checkIn: text(form, 'checkIn'),
      checkOut: text(form, 'checkOut'),
      guests: Number(text(form, 'guests')),
      customer: {
        fullName: text(form, 'fullName'),
        email: text(form, 'email'),
      },
      paymentMethod: { type: 'CARD', token: text(form, 'cardToken') },
    },
    text(form, 'idempotencyKey'),
  );

  if (result.ok) {
    redirect(`/bookings/${result.data.bookingId}?created=1`);
  }
  // A booking that ended FAILED (payment declined, no rooms) has an id:
  // its page explains what happened.
  if (result.problem.bookingId) {
    redirect(`/bookings/${result.problem.bookingId}`);
  }
  return {
    error: problemMessage(result.problem.code),
    correlationId: result.correlationId,
  };
}

export async function submitCancellation(form: FormData): Promise<void> {
  const bookingId = text(form, 'bookingId');
  const result = await cancelBooking(
    bookingId,
    text(form, 'reason') || 'Cancelada por el cliente desde la web',
  );
  const outcome = result.ok
    ? 'cancelled=1'
    : `error=${encodeURIComponent(result.problem.code)}`;
  redirect(`/bookings/${bookingId}?${outcome}`);
}

export async function findBooking(form: FormData): Promise<void> {
  const bookingId = text(form, 'bookingId').toUpperCase();
  redirect(bookingId ? `/bookings/${bookingId}` : '/bookings');
}
