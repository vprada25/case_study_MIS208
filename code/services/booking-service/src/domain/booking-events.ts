import type { DomainEvent, MoneyDto } from '@hotel-booking/shared-kernel';

export interface BookingConfirmedPayload {
  readonly bookingId: string;
  readonly hotelId: string;
  readonly roomTypeId: string;
  readonly roomNumber: string;
  readonly checkIn: string;
  readonly checkOut: string;
  readonly nights: number;
  readonly guests: number;
  readonly customer: { readonly fullName: string; readonly email: string };
  readonly totalPrice: MoneyDto;
  readonly paymentId: string;
}

export interface BookingCancelledPayload {
  readonly bookingId: string;
  readonly hotelId: string;
  readonly checkIn: string;
  readonly customer: { readonly fullName: string; readonly email: string };
  readonly refunded: boolean;
  readonly refundAmount: MoneyDto | null;
  readonly reason: string | null;
}

export type BookingConfirmedEvent = DomainEvent<BookingConfirmedPayload>;
export type BookingCancelledEvent = DomainEvent<BookingCancelledPayload>;
