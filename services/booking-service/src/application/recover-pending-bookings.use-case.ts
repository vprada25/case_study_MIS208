import type { EventBus } from '@hotel-booking/shared-kernel';
import type { Booking } from '../domain/booking.js';
import type {
  BookingRepository,
  Clock,
  IdGenerator,
  PaymentGateway,
  RoomInventoryGateway,
} from './ports.js';

/** Same as the hold TTL: after it, no saga can still be running. */
export const PENDING_TIMEOUT_MS = 10 * 60 * 1000;

export const SAGA_TIMEOUT = 'SAGA_TIMEOUT';

/**
 * Finishes sagas interrupted by a crash or an unreachable participant.
 * A booking that was charged tries to go forward (confirm the hold);
 * otherwise every completed step is compensated and the booking FAILS.
 */
export class RecoverPendingBookingsUseCase {
  constructor(
    private readonly bookings: BookingRepository,
    private readonly inventory: RoomInventoryGateway,
    private readonly payments: PaymentGateway,
    private readonly eventBus: EventBus,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
  ) {}

  /** Returns how many bookings left the PENDING status. */
  async execute(): Promise<number> {
    const limit = new Date(this.clock.now().getTime() - PENDING_TIMEOUT_MS);
    const stuck = await this.bookings.findPendingCreatedBefore(limit);
    let recovered = 0;
    for (const booking of stuck) {
      if (await this.recover(booking)) recovered += 1;
    }
    return recovered;
  }

  private async recover(booking: Booking): Promise<boolean> {
    const { holdId, paymentId } = booking;

    if (holdId && paymentId) {
      const confirmed = await this.inventory.confirmHold(holdId);
      if (confirmed.ok) {
        booking.confirm(paymentId);
        await this.bookings.save(booking);
        await this.eventBus.publish(
          booking.toConfirmedEvent(this.ids.eventId(), this.clock.now()),
        );
        return true;
      }
    }
    if (paymentId) {
      const refund = await this.payments.refund(paymentId);
      if (!refund.ok) return false; // try again in the next run
    }
    if (holdId) {
      await this.inventory.releaseHold(holdId);
    }
    booking.markFailed(SAGA_TIMEOUT);
    await this.bookings.save(booking);
    await this.eventBus.publish(
      booking.toFailedEvent(this.ids.eventId(), this.clock.now()),
    );
    return true;
  }
}
