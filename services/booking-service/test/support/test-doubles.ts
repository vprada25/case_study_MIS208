import {
  failure,
  Money,
  success,
  type Result,
} from '@hotel-booking/shared-kernel';
import type {
  Clock,
  IdGenerator,
  PaymentGateway,
  RoomInventoryGateway,
} from '../../src/application/ports.js';
import {
  DependencyUnavailableError,
  RemoteRejectionError,
  type BookingError,
} from '../../src/domain/booking-errors.js';
import type {
  ChargeRequest,
  HoldRequest,
  RoomHold,
} from '../../src/domain/booking.js';

export class ManualClock implements Clock {
  private current: Date;

  constructor(iso = '2027-01-10T15:00:00.000Z') {
    this.current = new Date(iso);
  }

  now(): Date {
    return new Date(this.current);
  }

  advanceMinutes(minutes: number): void {
    this.current = new Date(this.current.getTime() + minutes * 60_000);
  }

  set(iso: string): void {
    this.current = new Date(iso);
  }
}

export class SequentialIdGenerator implements IdGenerator {
  private bookings = 0;
  private events = 0;

  bookingId(checkIn: Date): string {
    this.bookings += 1;
    const day = checkIn.toISOString().slice(0, 10).replaceAll('-', '');
    return `BKG-${day}-${String(this.bookings).padStart(4, '0')}`;
  }

  eventId(): string {
    this.events += 1;
    return `evt-${this.events}`;
  }
}

export const utcDate = (value: string): Date =>
  new Date(`${value}T00:00:00.000Z`);

export const unavailable = (): DependencyUnavailableError =>
  new DependencyUnavailableError('connection refused');

export const rejected = (code: string): RemoteRejectionError =>
  new RemoteRejectionError(code, `${code} (simulated)`);

type Step<T> = () => Result<T, BookingError>;

/** Inventory whose answers each test can program; it records every call. */
export class FakeInventory implements RoomInventoryGateway {
  readonly calls: string[] = [];
  onHold: Step<RoomHold> = () =>
    success({
      holdId: 'HLD-1',
      roomNumber: '305',
      totalPrice: Money.of(780_000, 'COP'),
    });
  onConfirm: Step<void> = () => success(undefined);
  onRelease: Step<void> = () => success(undefined);

  async holdRoom(
    request: HoldRequest,
  ): Promise<Result<RoomHold, BookingError>> {
    this.calls.push(`hold:${request.bookingId}`);
    return this.onHold();
  }

  async confirmHold(holdId: string): Promise<Result<void, BookingError>> {
    this.calls.push(`confirm:${holdId}`);
    return this.onConfirm();
  }

  async releaseHold(holdId: string): Promise<Result<void, BookingError>> {
    this.calls.push(`release:${holdId}`);
    return this.onRelease();
  }
}

export class FakePayments implements PaymentGateway {
  readonly calls: string[] = [];
  onCharge: Step<{ paymentId: string }> = () => success({ paymentId: 'PAY-1' });
  onRefund: Step<{ amount: Money }> = () =>
    success({ amount: Money.of(780_000, 'COP') });

  async charge(
    request: ChargeRequest,
  ): Promise<Result<{ paymentId: string }, BookingError>> {
    this.calls.push(`charge:${request.bookingId}:${request.amount.amount}`);
    return this.onCharge();
  }

  async refund(
    paymentId: string,
  ): Promise<Result<{ amount: Money }, BookingError>> {
    this.calls.push(`refund:${paymentId}`);
    return this.onRefund();
  }
}

export const fail =
  <T>(error: BookingError): Step<T> =>
  () =>
    failure(error);
