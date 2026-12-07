import { randomUUID } from 'node:crypto';
import type { Availability, Booking, Problem } from '../../domain/booking';
import { signAccessToken } from './access-token';

/**
 * Server-side client of the API Gateway, the only backend this app knows.
 * Every call carries a correlation id so it can be followed in the logs
 * of the gateway and of the services.
 */
export type GatewayResult<T> =
  | {
      readonly ok: true;
      readonly status: number;
      readonly data: T;
      readonly correlationId: string;
    }
  | {
      readonly ok: false;
      readonly problem: Problem;
      readonly correlationId: string;
    };

export const gatewayUrl = (): string =>
  process.env['GATEWAY_URL'] ?? 'http://localhost:3000';

const CLIENT_ID = 'web-app';

function accessToken(): string {
  const secret = process.env['JWT_SECRET'];
  if (!secret) throw new Error('JWT_SECRET is not configured');
  return signAccessToken(CLIENT_ID, secret, Date.now());
}

interface CallOptions {
  readonly method?: 'GET' | 'POST';
  readonly body?: unknown;
  readonly authenticated?: boolean;
  readonly idempotencyKey?: string;
}

async function call<T>(
  path: string,
  options: CallOptions = {},
): Promise<GatewayResult<T>> {
  const correlationId = `web-${randomUUID()}`;
  const headers: Record<string, string> = {
    accept: 'application/json',
    'x-correlation-id': correlationId,
  };
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  if (options.authenticated)
    headers['authorization'] = `Bearer ${accessToken()}`;
  if (options.idempotencyKey) {
    headers['idempotency-key'] = options.idempotencyKey;
  }

  let response: Response;
  try {
    response = await fetch(new URL(path, gatewayUrl()), {
      method: options.method ?? 'GET',
      headers,
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
      ...(options.body !== undefined
        ? { body: JSON.stringify(options.body) }
        : {}),
    });
  } catch {
    return {
      ok: false,
      correlationId,
      problem: { status: 503, code: 'GATEWAY_UNREACHABLE' },
    };
  }

  const text = await response.text();
  const body: unknown = text ? JSON.parse(text) : undefined;
  if (response.ok) {
    return {
      ok: true,
      status: response.status,
      data: body as T,
      correlationId,
    };
  }
  const problem = (body ?? {}) as Partial<Problem>;
  return {
    ok: false,
    correlationId,
    problem: {
      status: response.status,
      code: problem.code ?? 'UNEXPECTED_ERROR',
      ...(problem.detail ? { detail: problem.detail } : {}),
      ...(problem.bookingId ? { bookingId: problem.bookingId } : {}),
    },
  };
}

export interface AvailabilityQuery {
  readonly hotelId: string;
  readonly checkIn: string;
  readonly checkOut: string;
  readonly guests: number;
}

export function checkAvailability(
  query: AvailabilityQuery,
): Promise<GatewayResult<Availability>> {
  const params = new URLSearchParams({
    hotelId: query.hotelId,
    checkIn: query.checkIn,
    checkOut: query.checkOut,
    guests: String(query.guests),
  });
  return call(`/v1/rooms/availability?${params.toString()}`);
}

export interface CreateBookingRequest {
  readonly hotelId: string;
  readonly roomTypeId: string;
  readonly checkIn: string;
  readonly checkOut: string;
  readonly guests: number;
  readonly customer: { readonly fullName: string; readonly email: string };
  readonly paymentMethod: { readonly type: 'CARD'; readonly token: string };
}

export function createBooking(
  request: CreateBookingRequest,
  idempotencyKey: string,
): Promise<GatewayResult<Booking>> {
  return call('/v1/bookings', {
    method: 'POST',
    body: request,
    authenticated: true,
    idempotencyKey,
  });
}

export function getBooking(bookingId: string): Promise<GatewayResult<Booking>> {
  return call(`/v1/bookings/${encodeURIComponent(bookingId)}`, {
    authenticated: true,
  });
}

export function cancelBooking(
  bookingId: string,
  reason: string,
): Promise<GatewayResult<Booking>> {
  return call(`/v1/bookings/${encodeURIComponent(bookingId)}/cancel`, {
    method: 'POST',
    body: { reason },
    authenticated: true,
  });
}

export interface ServiceHealth {
  readonly status: 'UP' | 'DEGRADED';
  readonly services: readonly {
    readonly service: string;
    readonly status: 'UP' | 'DOWN';
  }[];
}

/** Health of every service as the gateway sees it; null if unreachable. */
export async function servicesHealth(): Promise<ServiceHealth | null> {
  try {
    // 200 when all services are UP and 503 when any is DOWN: both carry
    // the detail per service.
    const response = await fetch(new URL('/health/services', gatewayUrl()), {
      cache: 'no-store',
      signal: AbortSignal.timeout(5_000),
    });
    return (await response.json()) as ServiceHealth;
  } catch {
    return null;
  }
}
