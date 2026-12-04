/** JSON Schemas mirroring the request definitions of openapi.yaml. */
const money = {
  type: 'object',
  required: ['amount', 'currency'],
  additionalProperties: false,
  properties: {
    amount: { type: 'number', exclusiveMinimum: 0 },
    currency: { type: 'string', pattern: '^[A-Z]{3}$' },
  },
} as const;

export const idempotencyHeadersSchema = {
  type: 'object',
  required: ['idempotency-key'],
  properties: { 'idempotency-key': { type: 'string', format: 'uuid' } },
} as const;

export const createPaymentBodySchema = {
  type: 'object',
  required: ['bookingId', 'amount', 'paymentMethod'],
  additionalProperties: false,
  properties: {
    bookingId: { type: 'string', minLength: 1 },
    amount: money,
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

export const refundBodySchema = {
  type: ['object', 'null'],
  additionalProperties: false,
  properties: { amount: money },
} as const;

export const paymentIdParamsSchema = {
  type: 'object',
  required: ['paymentId'],
  properties: { paymentId: { type: 'string', minLength: 1 } },
} as const;

export interface MoneyBody {
  amount: number;
  currency: string;
}

export interface IdempotencyHeaders {
  'idempotency-key': string;
}

export interface CreatePaymentBody {
  bookingId: string;
  amount: MoneyBody;
  paymentMethod: { type: 'CARD'; token: string };
}

export interface RefundBody {
  amount?: MoneyBody;
}

export interface PaymentIdParams {
  paymentId: string;
}
