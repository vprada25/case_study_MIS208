/**
 * JSON Schemas Fastify uses to validate requests before any business logic
 * runs. They mirror the request definitions of openapi.yaml.
 */
const hotelId = { type: 'string', pattern: '^HTL-[A-Z]{3}-\\d{2}$' } as const;
const date = { type: 'string', format: 'date' } as const;
const guests = { type: 'integer', minimum: 1, maximum: 8 } as const;

export const availabilityQuerySchema = {
  type: 'object',
  required: ['hotelId', 'checkIn', 'checkOut'],
  properties: {
    hotelId,
    checkIn: date,
    checkOut: date,
    guests: { ...guests, default: 1 },
  },
} as const;

export const createRoomHoldBodySchema = {
  type: 'object',
  required: [
    'hotelId',
    'roomTypeId',
    'checkIn',
    'checkOut',
    'guests',
    'bookingId',
  ],
  additionalProperties: false,
  properties: {
    hotelId,
    roomTypeId: { type: 'string', minLength: 1 },
    checkIn: date,
    checkOut: date,
    guests,
    bookingId: { type: 'string', minLength: 1 },
  },
} as const;

export const holdIdParamsSchema = {
  type: 'object',
  required: ['holdId'],
  properties: { holdId: { type: 'string', minLength: 1 } },
} as const;

export interface AvailabilityQuery {
  hotelId: string;
  checkIn: string;
  checkOut: string;
  guests: number;
}

export interface CreateRoomHoldBody {
  hotelId: string;
  roomTypeId: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  bookingId: string;
}

export interface HoldIdParams {
  holdId: string;
}
