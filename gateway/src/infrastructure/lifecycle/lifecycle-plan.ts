import type { VersionLifecycle } from './version-lifecycle.js';

/**
 * Versions in retirement. Empty while every service publishes only /v1.
 * When /v2/bookings is published, v1 enters the plan, for example:
 *
 *   {
 *     prefix: '/v1/bookings',
 *     deprecatedAt: new Date('2027-06-01T00:00:00Z'),
 *     sunsetAt: new Date('2027-12-01T00:00:00Z'),
 *     successor: '/v2/bookings',
 *     documentation: 'https://hotel-booking.example/docs/migrate-to-v2',
 *   }
 */
export const LIFECYCLE_PLAN: readonly VersionLifecycle[] = [];
