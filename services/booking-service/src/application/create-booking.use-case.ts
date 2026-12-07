import {
  failure,
  success,
  type EventBus,
  type Result,
} from '@hotel-booking/shared-kernel';
import type { BookingError } from '../domain/booking-errors.js';
import {
  Booking,
  type CreateBookingProps,
  type PaymentMethod,
} from '../domain/booking.js';
import type {
  BookingRepository,
  Clock,
  IdGenerator,
  PaymentGateway,
  RoomInventoryGateway,
} from './ports.js';

export interface CreateBookingCommand extends Omit<
  CreateBookingProps,
  'bookingId'
> {
  readonly paymentMethod: PaymentMethod;
}

/** Orchestrated saga: hold a room, charge, confirm (Activity 12). */
export class CreateBookingUseCase {
  constructor(
    private readonly bookings: BookingRepository,
    private readonly inventory: RoomInventoryGateway,
    private readonly payments: PaymentGateway,
    private readonly eventBus: EventBus,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
  ) {}

  async execute(
    command: CreateBookingCommand,
  ): Promise<Result<Booking, BookingError>> {
    const bookingId = this.ids.bookingId(command.checkIn);
    const props = { ...command, bookingId };
    const created = Booking.create(props, this.clock.now());
    if (!created.ok) return created;
    const booking = created.value; // PENDING
    await this.bookings.save(booking);

    // Step 1: hold a room (the price is locked with the hold)
    const hold = await this.inventory.holdRoom(booking.toHoldRequest());
    if (!hold.ok) return this.fail(booking, hold.error);
    booking.assignRoom(hold.value);
    await this.bookings.save(booking);

    // Step 2: charge the customer. Compensation: release the room
    const payment = await this.payments.charge(
      booking.toChargeRequest(command.paymentMethod),
    );
    if (!payment.ok) {
      await this.inventory.releaseHold(hold.value.holdId);
      return this.fail(booking, payment.error);
    }
    booking.recordPayment(payment.value.paymentId);
    await this.bookings.save(booking);

    // Step 3: confirm the hold. Compensation: refund and release
    const confirmed = await this.inventory.confirmHold(hold.value.holdId);
    if (!confirmed.ok) {
      const refund = await this.payments.refund(payment.value.paymentId);
      if (!refund.ok) {
        // Stays PENDING: the recovery job retries the refund
        return failure(refund.error.withBooking(booking.id));
      }
      await this.inventory.releaseHold(hold.value.holdId);
      return this.fail(booking, confirmed.error);
    }

    // Step 4: confirm the booking and announce it
    const now = this.clock.now();
    booking.confirm(payment.value.paymentId);
    await this.bookings.save(booking);
    await this.eventBus.publish(
      booking.toConfirmedEvent(this.ids.eventId(), now),
    );
    return success(booking);
  }

  private async fail(
    booking: Booking,
    error: BookingError,
  ): Promise<Result<Booking, BookingError>> {
    booking.markFailed(error.code);
    await this.bookings.save(booking);
    await this.eventBus.publish(
      booking.toFailedEvent(this.ids.eventId(), this.clock.now()),
    );
    return failure(error.withBooking(booking.id));
  }
}
