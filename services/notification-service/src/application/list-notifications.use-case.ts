import type { Notification } from '../domain/notification.js';
import type { NotificationLog } from './ports.js';

export class ListNotificationsUseCase {
  constructor(private readonly log: NotificationLog) {}

  execute(bookingId: string): Promise<Notification[]> {
    return this.log.findByBooking(bookingId);
  }
}
