/** JSON Schemas mirroring the request definitions of openapi.yaml. */
export const idempotencyHeadersSchema = {
  type: 'object',
  required: ['idempotency-key'],
  properties: { 'idempotency-key': { type: 'string', format: 'uuid' } },
} as const;

export const createBookingBodySchema = {
  type: 'object',
  required: [
    'hotelId',
    'roomTypeId',
    'checkIn',
    'checkOut',
    'guests',
    'customer',
    'paymentMethod',
  ],
  additionalProperties: false,
  properties: {
    hotelId: { type: 'string', minLength: 1 },
    roomTypeId: { type: 'string', minLength: 1 },
    checkIn: { type: 'string', format: 'date' },
    checkOut: { type: 'string', format: 'date' },
    guests: { type: 'integer', minimum: 1, maximum: 8 },
    customer: {
      type: 'object',
      required: ['fullName', 'email'],
      additionalProperties: false,
      properties: {
        fullName: { type: 'string', minLength: 3, maxLength: 120 },
        email: { type: 'string', format: 'email' },
      },
    },
    paymentMethod: {
      type: 'object',
      required: ['type', 'token'],
      additionalProperties: false,
      properties: {
        type: { type: 'string', enum: ['CARD'] },
        token: { type: 'string', minLength: 1 },
      },
    },
  },
} as const;

export const cancelBookingBodySchema = {
  type: ['object', 'null'],
  additionalProperties: false,
  properties: { reason: { type: 'string', maxLength: 200 } },
} as const;

export const bookingIdParamsSchema = {
  type: 'object',
  required: ['bookingId'],
  properties: { bookingId: { type: 'string', minLength: 1 } },
} as const;

export interface IdempotencyHeaders {
  'idempotency-key': string;
}

export interface CreateBookingBody {
  hotelId: string;
  roomTypeId: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  customer: { fullName: string; email: string };
  paymentMethod: { type: 'CARD'; token: string };
}

export interface CancelBookingBody {
  reason?: string;
}

export interface BookingIdParams {
  bookingId: string;
}
