import {
  failure,
  success,
  type Money,
  type Result,
} from '@hotel-booking/shared-kernel';
import {
  BookingNotCancellableError,
  IllegalBookingTransitionError,
  type InvalidCustomerError,
  type InvalidStayError,
} from './booking-errors.js';
import type {
  BookingCancelledEvent,
  BookingConfirmedEvent,
  BookingFailedEvent,
} from './booking-events.js';
import { Customer } from './customer.js';
import { StayPeriod } from './stay-period.js';

export type BookingStatus = 'PENDING' | 'CONFIRMED' | 'FAILED' | 'CANCELLED';

/** Cancellations at least this long before check-in are fully refunded. */
export const FREE_CANCELLATION_MS = 48 * 60 * 60 * 1000;

export interface CreateBookingProps {
  readonly bookingId: string;
  readonly hotelId: string;
  readonly roomTypeId: string;
  readonly checkIn: Date;
  readonly checkOut: Date;
  readonly guests: number;
  readonly customer: { readonly fullName: string; readonly email: string };
}

/** Room held by the inventory for this booking, with its locked price. */
export interface RoomHold {
  readonly holdId: string;
  readonly roomNumber: string;
  readonly totalPrice: Money;
}

export interface HoldRequest {
  readonly bookingId: string;
  readonly hotelId: string;
  readonly roomTypeId: string;
  readonly checkIn: Date;
  readonly checkOut: Date;
  readonly guests: number;
}

export interface ChargeRequest {
  readonly bookingId: string;
  readonly amount: Money;
  readonly paymentMethod: PaymentMethod;
}

export interface PaymentMethod {
  readonly type: 'CARD';
  readonly token: string;
}

const formatDate = (date: Date): string => date.toISOString().slice(0, 10);

const startOfUtcDay = (date: Date): Date =>
  new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );

/** Aggregate root: the booking only changes state through these methods. */
export class Booking {
  private currentStatus: BookingStatus = 'PENDING';
  private hold: RoomHold | undefined;
  private chargedPaymentId: string | undefined;
  private failure: string | undefined;
  private cancellation: string | undefined;

  private constructor(
    readonly id: string,
    readonly hotelId: string,
    readonly roomTypeId: string,
    readonly stay: StayPeriod,
    readonly guests: number,
    readonly customer: Customer,
    readonly createdAt: Date,
  ) {}

  /** A new booking is PENDING until the saga confirms it. */
  static create(
    props: CreateBookingProps,
    now: Date,
  ): Result<Booking, InvalidStayError | InvalidCustomerError> {
    const stay = StayPeriod.create(
      props.checkIn,
      props.checkOut,
      startOfUtcDay(now),
    );
    if (!stay.ok) return stay;
    const customer = Customer.create(
      props.customer.fullName,
      props.customer.email,
    );
    if (!customer.ok) return customer;

    return success(
      new Booking(
        props.bookingId,
        props.hotelId,
        props.roomTypeId,
        stay.value,
        props.guests,
        customer.value,
        now,
      ),
    );
  }

  get status(): BookingStatus {
    return this.currentStatus;
  }

  get holdId(): string | undefined {
    return this.hold?.holdId;
  }

  get roomNumber(): string | undefined {
    return this.hold?.roomNumber;
  }

  get totalPrice(): Money | undefined {
    return this.hold?.totalPrice;
  }

  get paymentId(): string | undefined {
    return this.chargedPaymentId;
  }

  get failureReason(): string | undefined {
    return this.failure;
  }

  get cancellationReason(): string | undefined {
    return this.cancellation;
  }

  assignRoom(hold: RoomHold): void {
    this.assertStatus('PENDING', 'assign a room');
    this.hold = hold;
  }

  /** Remembers the charge before the last step, for recovery. */
  recordPayment(paymentId: string): void {
    this.assertStatus('PENDING', 'record a payment');
    this.chargedPaymentId = paymentId;
  }

  /** Only a booking with a room and an approved payment is confirmed. */
  confirm(paymentId: string): void {
    this.assertStatus('PENDING', 'confirm');
    if (!this.hold) {
      throw new IllegalBookingTransitionError(
        `Booking ${this.id} has no room assigned.`,
      );
    }
    this.chargedPaymentId = paymentId;
    this.currentStatus = 'CONFIRMED';
  }

  markFailed(reason: string): void {
    this.assertStatus('PENDING', 'mark as failed');
    this.failure = reason;
    this.currentStatus = 'FAILED';
  }

  /** Full refund when cancelled at least 48 hours before check-in. */
  isRefundable(now: Date): boolean {
    const deadline = this.stay.checkIn.getTime() - FREE_CANCELLATION_MS;
    return now.getTime() <= deadline;
  }

  /** A CONFIRMED booking can be cancelled until check-in. */
  ensureCancellable(now: Date): Result<void, BookingNotCancellableError> {
    if (this.currentStatus !== 'CONFIRMED') {
      return failure(
        new BookingNotCancellableError(
          `Booking ${this.id} is ${this.currentStatus}.`,
        ),
      );
    }
    if (now >= this.stay.checkIn) {
      return failure(
        new BookingNotCancellableError(
          `Check-in of booking ${this.id} has already started.`,
        ),
      );
    }
    return success(undefined);
  }

  cancel(now: Date, reason?: string): Result<void, BookingNotCancellableError> {
    const allowed = this.ensureCancellable(now);
    if (!allowed.ok) return allowed;
    this.cancellation = reason;
    this.currentStatus = 'CANCELLED';
    return success(undefined);
  }

  toHoldRequest(): HoldRequest {
    return {
      bookingId: this.id,
      hotelId: this.hotelId,
      roomTypeId: this.roomTypeId,
      checkIn: this.stay.checkIn,
      checkOut: this.stay.checkOut,
      guests: this.guests,
    };
  }

  toChargeRequest(paymentMethod: PaymentMethod): ChargeRequest {
    if (!this.hold) {
      throw new IllegalBookingTransitionError(
        `Booking ${this.id} has no price yet.`,
      );
    }
    return {
      bookingId: this.id,
      amount: this.hold.totalPrice,
      paymentMethod,
    };
  }

  toConfirmedEvent(eventId: string, now: Date): BookingConfirmedEvent {
    if (this.currentStatus !== 'CONFIRMED' || !this.hold) {
      throw new IllegalBookingTransitionError(
        `Booking ${this.id} is not confirmed.`,
      );
    }
    return {
      eventId,
      eventName: 'BookingConfirmed',
      occurredOn: now,
      payload: {
        bookingId: this.id,
        hotelId: this.hotelId,
        roomTypeId: this.roomTypeId,
        roomNumber: this.hold.roomNumber,
        checkIn: formatDate(this.stay.checkIn),
        checkOut: formatDate(this.stay.checkOut),
        nights: this.stay.nights(),
        guests: this.guests,
        customer: this.customer.toJSON(),
        totalPrice: this.hold.totalPrice.toJSON(),
        paymentId: this.chargedPaymentId ?? '',
      },
    };
  }

  toFailedEvent(eventId: string, now: Date): BookingFailedEvent {
    if (this.currentStatus !== 'FAILED') {
      throw new IllegalBookingTransitionError(
        `Booking ${this.id} has not failed.`,
      );
    }
    return {
      eventId,
      eventName: 'BookingFailed',
      occurredOn: now,
      payload: {
        bookingId: this.id,
        hotelId: this.hotelId,
        roomTypeId: this.roomTypeId,
        checkIn: formatDate(this.stay.checkIn),
        checkOut: formatDate(this.stay.checkOut),
        customer: this.customer.toJSON(),
        reason: this.failure ?? 'UNKNOWN',
      },
    };
  }

  toCancelledEvent(
    eventId: string,
    now: Date,
    refundAmount: Money | undefined,
  ): BookingCancelledEvent {
    return {
      eventId,
      eventName: 'BookingCancelled',
      occurredOn: now,
      payload: {
        bookingId: this.id,
        hotelId: this.hotelId,
        checkIn: formatDate(this.stay.checkIn),
        customer: this.customer.toJSON(),
        refunded: refundAmount !== undefined,
        refundAmount: refundAmount?.toJSON() ?? null,
        reason: this.cancellation ?? null,
      },
    };
  }

  private assertStatus(expected: BookingStatus, action: string): void {
    if (this.currentStatus !== expected) {
      throw new IllegalBookingTransitionError(
        `Cannot ${action}: booking ${this.id} is ${this.currentStatus}.`,
      );
    }
  }
}
