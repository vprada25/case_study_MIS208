import type { Notification } from '../domain/notification.js';

export interface EmailMessage {
  readonly to: string;
  readonly subject: string;
  readonly body: string;
}

/** Delivery channel (an SMTP server or an e-mail API in production). */
export interface EmailSender {
  send(message: EmailMessage): Promise<void>;
}

export interface NotificationLog {
  findByEventId(eventId: string): Promise<Notification | undefined>;
  findByBooking(bookingId: string): Promise<Notification[]>;
  save(notification: Notification): Promise<void>;
}

export interface Clock {
  now(): Date;
}

export interface IdGenerator {
  next(prefix: string): string;
}
