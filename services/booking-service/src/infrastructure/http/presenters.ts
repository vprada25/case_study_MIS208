import type { MoneyDto } from '@hotel-booking/shared-kernel';
import type { Booking, BookingStatus } from '../../domain/booking.js';

/** Contract dates are calendar days (YYYY-MM-DD) interpreted in UTC. */
export const parseDate = (value: string): Date =>
  new Date(`${value}T00:00:00.000Z`);

const formatDate = (date: Date): string => date.toISOString().slice(0, 10);

export interface BookingResponse {
  readonly bookingId: string;
  readonly status: BookingStatus;
  readonly hotelId: string;
  readonly roomTypeId: string;
  readonly roomNumber?: string;
  readonly checkIn: string;
  readonly checkOut: string;
  readonly nights: number;
  readonly guests: number;
  readonly customer: { readonly fullName: string; readonly email: string };
  readonly totalPrice?: MoneyDto;
  readonly paymentId?: string;
  readonly failureReason?: string;
  readonly cancellationReason?: string;
  readonly createdAt: string;
}

export const toBookingResponse = (booking: Booking): BookingResponse => ({
  bookingId: booking.id,
  status: booking.status,
  hotelId: booking.hotelId,
  roomTypeId: booking.roomTypeId,
  ...(booking.roomNumber ? { roomNumber: booking.roomNumber } : {}),
  checkIn: formatDate(booking.stay.checkIn),
  checkOut: formatDate(booking.stay.checkOut),
  nights: booking.stay.nights(),
  guests: booking.guests,
  customer: booking.customer.toJSON(),
  ...(booking.totalPrice ? { totalPrice: booking.totalPrice.toJSON() } : {}),
  ...(booking.paymentId ? { paymentId: booking.paymentId } : {}),
  ...(booking.failureReason ? { failureReason: booking.failureReason } : {}),
  ...(booking.cancellationReason
    ? { cancellationReason: booking.cancellationReason }
    : {}),
  createdAt: booking.createdAt.toISOString(),
});
