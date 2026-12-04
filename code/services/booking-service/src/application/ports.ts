import type { Money, Result } from '@hotel-booking/shared-kernel';
import type { BookingError } from '../domain/booking-errors.js';
import type {
  Booking,
  ChargeRequest,
  HoldRequest,
  RoomHold,
} from '../domain/booking.js';

export interface BookingRepository {
  save(booking: Booking): Promise<void>;
  findById(bookingId: string): Promise<Booking | undefined>;
  /** PENDING bookings created before the given instant (stuck sagas). */
  findPendingCreatedBefore(instant: Date): Promise<Booking[]>;
}

/** room-inventory-service as seen by the saga. */
export interface RoomInventoryGateway {
  holdRoom(request: HoldRequest): Promise<Result<RoomHold, BookingError>>;
  confirmHold(holdId: string): Promise<Result<void, BookingError>>;
  /** Idempotent: releasing a released hold succeeds. */
  releaseHold(holdId: string): Promise<Result<void, BookingError>>;
}

/** payment-service as seen by the saga. */
export interface PaymentGateway {
  charge(
    request: ChargeRequest,
  ): Promise<Result<{ paymentId: string }, BookingError>>;
  /** Full refund; idempotent per payment. */
  refund(paymentId: string): Promise<Result<{ amount: Money }, BookingError>>;
}

export interface Clock {
  now(): Date;
}

export interface IdGenerator {
  /** Such as BKG-20270115-3F9A2C (the date is the check-in). */
  bookingId(checkIn: Date): string;
  eventId(): string;
}
