import { KeyedLock } from '@hotel-booking/shared-kernel';
import type { BookingStatusEvent } from '../domain/booking-events.js';
import { composeMessage } from '../domain/booking-messages.js';
import type { Notification } from '../domain/notification.js';
import type {
  Clock,
  EmailSender,
  IdGenerator,
  NotificationLog,
} from './ports.js';

export type NotifyOutcome = 'SENT' | 'DUPLICATE';

/**
 * Tells the customer the new status of the booking. The broker delivers
 * at least once, so an event already handled is skipped (idempotent
 * consumer): a redelivery never sends the same e-mail twice.
 */
export class NotifyCustomerUseCase {
  private readonly lock = new KeyedLock();

  constructor(
    private readonly log: NotificationLog,
    private readonly sender: EmailSender,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
  ) {}

  async execute(event: BookingStatusEvent): Promise<NotifyOutcome> {
    return this.lock.run(event.eventId, async () => {
      if (await this.log.findByEventId(event.eventId)) return 'DUPLICATE';

      const { subject, body } = composeMessage(event);
      const recipient = event.payload.customer.email;
      await this.sender.send({ to: recipient, subject, body });

      const notification: Notification = {
        notificationId: this.ids.next('NTF'),
        eventId: event.eventId,
        eventName: event.eventName,
        bookingId: event.payload.bookingId,
        channel: 'EMAIL',
        recipient,
        subject,
        body,
        sentAt: this.clock.now(),
      };
      await this.log.save(notification);
      return 'SENT';
    });
  }
}
