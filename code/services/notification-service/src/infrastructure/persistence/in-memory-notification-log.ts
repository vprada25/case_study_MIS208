import type { NotificationLog } from '../../application/ports.js';
import type { Notification } from '../../domain/notification.js';

export class InMemoryNotificationLog implements NotificationLog {
  private readonly byEvent = new Map<string, Notification>();

  async findByEventId(eventId: string): Promise<Notification | undefined> {
    return this.byEvent.get(eventId);
  }

  async findByBooking(bookingId: string): Promise<Notification[]> {
    return [...this.byEvent.values()].filter(
      (notification) => notification.bookingId === bookingId,
    );
  }

  async save(notification: Notification): Promise<void> {
    this.byEvent.set(notification.eventId, notification);
  }
}
