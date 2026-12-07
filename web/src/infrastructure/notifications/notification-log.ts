/**
 * DEVELOPMENT TOOL. The notification service is internal and the gateway
 * does not publish it: in production the customer receives the e-mail.
 * To show the e-mails of the demo, the server of this app reads them from
 * the service directly, only when NOTIFICATION_SERVICE_URL is set.
 */
export interface SentNotification {
  readonly notificationId: string;
  readonly eventName: string;
  readonly subject: string;
  readonly body: string;
  readonly recipient: string;
  readonly sentAt: string;
}

export const notificationLogEnabled = (): boolean =>
  Boolean(process.env['NOTIFICATION_SERVICE_URL']);

export async function sentNotifications(
  bookingId: string,
): Promise<readonly SentNotification[] | null> {
  const baseUrl = process.env['NOTIFICATION_SERVICE_URL'];
  if (!baseUrl) return null;
  try {
    const url = new URL('/v1/notifications', baseUrl);
    url.searchParams.set('bookingId', bookingId);
    const response = await fetch(url, {
      cache: 'no-store',
      signal: AbortSignal.timeout(3_000),
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { items: SentNotification[] };
    return body.items;
  } catch {
    return null;
  }
}
