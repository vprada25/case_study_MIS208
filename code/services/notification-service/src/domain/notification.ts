export type NotificationChannel = 'EMAIL';

/** Record of a message sent to a customer because of an event. */
export interface Notification {
  readonly notificationId: string;
  /** The event that caused it: at most one notification per event. */
  readonly eventId: string;
  readonly eventName: string;
  readonly bookingId: string;
  readonly channel: NotificationChannel;
  readonly recipient: string;
  readonly subject: string;
  readonly body: string;
  readonly sentAt: Date;
}
