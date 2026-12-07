import { DomainError } from '@hotel-booking/shared-kernel';

/**
 * Error of the booking process. When a booking was already registered (and
 * ended FAILED) the error carries its id so the client can look it up.
 */
export abstract class BookingError extends DomainError {
  private failedBookingId: string | undefined;

  get bookingId(): string | undefined {
    return this.failedBookingId;
  }

  withBooking(bookingId: string): this {
    this.failedBookingId = bookingId;
    return this;
  }
}

export class InvalidStayError extends BookingError {
  readonly code = 'INVALID_DATE_RANGE';
}

export class InvalidCustomerError extends BookingError {
  readonly code = 'INVALID_REQUEST';
}

export class BookingNotFoundError extends BookingError {
  readonly code = 'BOOKING_NOT_FOUND';

  constructor(bookingId: string) {
    super(`Booking ${bookingId} does not exist.`);
  }
}

export class BookingNotCancellableError extends BookingError {
  readonly code = 'BOOKING_NOT_CANCELLABLE';
}

/** A participant of the saga refused the step with a business error. */
export class RemoteRejectionError extends BookingError {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** A participant could not be reached or failed unexpectedly. */
export class DependencyUnavailableError extends BookingError {
  readonly code = 'DEPENDENCY_UNAVAILABLE';
}

/** A state transition the booking life cycle does not allow (a bug). */
export class IllegalBookingTransitionError extends DomainError {
  readonly code = 'ILLEGAL_BOOKING_TRANSITION';
}
