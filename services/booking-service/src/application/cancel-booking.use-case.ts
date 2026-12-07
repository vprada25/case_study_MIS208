import {
  failure,
  success,
  type EventBus,
  type Money,
  type Result,
} from '@hotel-booking/shared-kernel';
import {
  BookingNotFoundError,
  type BookingError,
} from '../domain/booking-errors.js';
import type { Booking } from '../domain/booking.js';
import type {
  BookingRepository,
  Clock,
  IdGenerator,
  PaymentGateway,
  RoomInventoryGateway,
} from './ports.js';

export interface CancelBookingCommand {
  readonly bookingId: string;
  readonly reason?: string;
}

/**
 * Frees the room, refunds when the policy allows it and announces the
 * cancellation. Every remote step is idempotent, so a cancellation that
 * failed half way can simply be retried.
 */
export class CancelBookingUseCase {
  constructor(
    private readonly bookings: BookingRepository,
    private readonly inventory: RoomInventoryGateway,
    private readonly payments: PaymentGateway,
    private readonly eventBus: EventBus,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
  ) {}

  async execute(
    command: CancelBookingCommand,
  ): Promise<Result<Booking, BookingError>> {
    const booking = await this.bookings.findById(command.bookingId);
    if (!booking) {
      return failure(new BookingNotFoundError(command.bookingId));
    }
    const now = this.clock.now();
    const allowed = booking.ensureCancellable(now);
    if (!allowed.ok) return allowed;

    if (booking.holdId) {
      const released = await this.inventory.releaseHold(booking.holdId);
      if (!released.ok) return released;
    }

    let refundAmount: Money | undefined;
    if (booking.isRefundable(now) && booking.paymentId) {
      const refund = await this.payments.refund(booking.paymentId);
      if (!refund.ok) return refund;
      refundAmount = refund.value.amount;
    }

    const cancelled = booking.cancel(now, command.reason);
    if (!cancelled.ok) return cancelled;
    await this.bookings.save(booking);
    await this.eventBus.publish(
      booking.toCancelledEvent(this.ids.eventId(), now, refundAmount),
    );
    return success(booking);
  }
}
