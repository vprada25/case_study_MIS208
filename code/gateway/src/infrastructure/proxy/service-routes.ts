export interface ServiceRoute {
  readonly prefix: string;
  readonly upstreamUrl: string;
}

const url = (name: string, fallback: string): string =>
  process.env[name] ?? fallback;

export const SERVICE_ROUTES: readonly ServiceRoute[] = [
  {
    prefix: '/v1/rooms',
    upstreamUrl: url('ROOM_INVENTORY_SERVICE_URL', 'http://localhost:3001'),
  },
  {
    prefix: '/v1/bookings',
    upstreamUrl: url('BOOKING_SERVICE_URL', 'http://localhost:3002'),
  },
  {
    prefix: '/v1/payments',
    upstreamUrl: url('PAYMENT_SERVICE_URL', 'http://localhost:3003'),
  },
];

/** Services the gateway monitors and lists in the contract catalog. */
export interface MonitoredService {
  readonly name: string;
  readonly baseUrl: string;
}

export const MONITORED_SERVICES: readonly MonitoredService[] = [
  {
    name: 'room-inventory-service',
    baseUrl: url('ROOM_INVENTORY_SERVICE_URL', 'http://localhost:3001'),
  },
  {
    name: 'booking-service',
    baseUrl: url('BOOKING_SERVICE_URL', 'http://localhost:3002'),
  },
  {
    name: 'payment-service',
    baseUrl: url('PAYMENT_SERVICE_URL', 'http://localhost:3003'),
  },
  {
    name: 'notification-service',
    baseUrl: url('NOTIFICATION_SERVICE_URL', 'http://localhost:3004'),
  },
];
