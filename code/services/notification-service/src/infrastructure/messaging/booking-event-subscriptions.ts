import type { EventBus } from '@hotel-booking/shared-kernel';
import type { NotifyCustomerUseCase } from '../../application/notify-customer.use-case.js';
import {
  BOOKING_STATUS_EVENTS,
  type BookingStatusEvent,
} from '../../domain/booking-events.js';

/** Choreography: the service reacts to booking events it subscribes to. */
export function subscribeToBookingEvents(
  eventBus: EventBus,
  notifyCustomer: NotifyCustomerUseCase,
): void {
  for (const eventName of BOOKING_STATUS_EVENTS) {
    eventBus.subscribe<BookingStatusEvent>(eventName, async (event) => {
      await notifyCustomer.execute(event);
    });
  }
}
