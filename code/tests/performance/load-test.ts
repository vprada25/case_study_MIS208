import { randomUUID } from 'node:crypto';
import autocannon, { type Result } from 'autocannon';
import { signAccessToken } from '../../gateway/src/infrastructure/security/jwt.js';

/**
 * Load tests of the published API (Activity 15). Start the services and
 * the gateway first (see README.md), then run `npm run test:performance`.
 */
const env = process.env;
const GATEWAY_URL = env['GATEWAY_URL'] ?? 'http://localhost:3000';
const INVENTORY_URL =
  env['ROOM_INVENTORY_SERVICE_URL'] ?? 'http://localhost:3001';
const DURATION_S = Number(env['LOAD_DURATION_S'] ?? 20);
const CONNECTIONS = Number(env['LOAD_CONNECTIONS'] ?? 50);

const jwtSecret = env['JWT_SECRET'];
if (!jwtSecret) {
  console.error('JWT_SECRET is required (the same as the gateway)');
  process.exit(1);
}
const token = signAccessToken(
  { sub: 'load-test', exp: Math.floor(Date.now() / 1000) + 3600 },
  jwtSecret,
);

const AVAILABILITY_PATH =
  '/v1/rooms/availability?hotelId=HTL-BOG-01&checkIn=2027-03-10' +
  '&checkOut=2027-03-12&guests=2';

const ROOM_TYPES = ['SINGLE-STD', 'DOUBLE-STD', 'SUITE-FAM'] as const;
const ROOMS_PER_TYPE = 6;

const isoDay = (offsetDays: number): string =>
  new Date(Date.UTC(2028, 0, 1) + offsetDays * 86_400_000)
    .toISOString()
    .slice(0, 10);

/**
 * The n-th booking gets a one-night stay that never overlaps a previous
 * one, so the test measures the whole saga and not rejected bookings.
 */
let bookingNumber = 0;
function nextBookingBody(): string {
  const n = bookingNumber++;
  const roomTypeId = ROOM_TYPES[n % ROOM_TYPES.length] ?? 'SINGLE-STD';
  const day = Math.floor(n / (ROOM_TYPES.length * ROOMS_PER_TYPE));
  return JSON.stringify({
    hotelId: 'HTL-BOG-01',
    roomTypeId,
    checkIn: isoDay(day),
    checkOut: isoDay(day + 1),
    guests: 1,
    customer: { fullName: 'Load Test', email: 'load.test@example.com' },
    paymentMethod: { type: 'CARD', token: 'tok_visa_approved' },
  });
}

interface Scenario {
  readonly name: string;
  readonly options: autocannon.Options;
}

const scenarios: Scenario[] = [
  {
    name: 'Availability, direct to room-inventory-service',
    options: { url: `${INVENTORY_URL}${AVAILABILITY_PATH}` },
  },
  {
    name: 'Availability through the API Gateway',
    options: { url: `${GATEWAY_URL}${AVAILABILITY_PATH}` },
  },
  {
    name: 'Create booking (full saga) through the API Gateway',
    options: {
      url: `${GATEWAY_URL}/v1/bookings`,
      requests: [
        {
          method: 'POST',
          setupRequest: (request) => ({
            ...request,
            headers: {
              'content-type': 'application/json',
              authorization: `Bearer ${token}`,
              'idempotency-key': randomUUID(),
            },
            body: nextBookingBody(),
          }),
        },
      ],
    },
  },
];

const ms = (value: number): string => value.toFixed(1);

function summarize(name: string, result: Result): string {
  const { latency, requests } = result;
  return [
    name,
    ms(requests.average),
    ms(latency.p50),
    ms(latency.p90),
    ms(latency.p99),
    ms(latency.max),
    String(result['2xx']),
    String(result.non2xx),
    String(result.errors + result.timeouts),
  ].join(' | ');
}

const rows: string[] = [];
for (const scenario of scenarios) {
  process.stdout.write(`Running: ${scenario.name}\n`);
  const result = await autocannon({
    connections: CONNECTIONS,
    duration: DURATION_S,
    ...scenario.options,
  });
  rows.push(`| ${summarize(scenario.name, result)} |`);
}

process.stdout.write(
  [
    '',
    `${CONNECTIONS} connections, ${DURATION_S} s per scenario`,
    '',
    '| Scenario | Req/s (avg) | p50 ms | p90 ms | p99 ms | max ms | 2xx | non-2xx | errors |',
    '|---|---|---|---|---|---|---|---|---|',
    ...rows,
    '',
  ].join('\n'),
);
