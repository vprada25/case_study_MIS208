import type { DomainEvent, MoneyDto } from '@hotel-booking/shared-kernel';

/**
 * The booking events as this service reads them (tolerant reader): only
 * the fields it needs, so booking-service can add fields without breaking
 * the consumer. The source of truth is booking-service/asyncapi.yaml.
 */
interface Guest {
  readonly fullName: string;
  readonly email: string;
}

export interface BookingConfirmedPayload {
  readonly bookingId: string;
  readonly hotelId: string;
  readonly roomNumber: string;
  readonly checkIn: string;
  readonly checkOut: string;
  readonly nights: number;
  readonly customer: Guest;
  readonly totalPrice: MoneyDto;
}

export interface BookingCancelledPayload {
  readonly bookingId: string;
  readonly hotelId: string;
  readonly checkIn: string;
  readonly customer: Guest;
  readonly refunded: boolean;
  readonly refundAmount: MoneyDto | null;
}

export interface BookingFailedPayload {
  readonly bookingId: string;
  readonly hotelId: string;
  readonly checkIn: string;
  readonly checkOut: string;
  readonly customer: Guest;
  readonly reason: string;
}

export type BookingStatusEvent =
  | (DomainEvent<BookingConfirmedPayload> & {
      readonly eventName: 'BookingConfirmed';
    })
  | (DomainEvent<BookingCancelledPayload> & {
      readonly eventName: 'BookingCancelled';
    })
  | (DomainEvent<BookingFailedPayload> & {
      readonly eventName: 'BookingFailed';
    });

export type BookingStatusEventName = BookingStatusEvent['eventName'];

export const BOOKING_STATUS_EVENTS: readonly BookingStatusEventName[] = [
  'BookingConfirmed',
  'BookingCancelled',
  'BookingFailed',
];
