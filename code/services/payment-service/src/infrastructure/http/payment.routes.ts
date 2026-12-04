import { Money, type IdempotentExecutor } from '@hotel-booking/shared-kernel';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type {
  CreatePaymentUseCase,
  GetPaymentUseCase,
  RefundPaymentUseCase,
} from '../../application/payment.use-cases.js';
import { toPaymentResponse, toRefundResponse } from './presenters.js';
import { toProblem } from './problem.js';
import {
  createPaymentBodySchema,
  idempotencyHeadersSchema,
  paymentIdParamsSchema,
  refundBodySchema,
  type CreatePaymentBody,
  type IdempotencyHeaders,
  type PaymentIdParams,
  type RefundBody,
} from './schemas.js';

/** What a retry with the same Idempotency-Key receives again. */
export interface StoredResponse {
  readonly statusCode: number;
  readonly body: unknown;
}

export interface PaymentRouteDependencies {
  readonly createPayment: CreatePaymentUseCase;
  readonly refundPayment: RefundPaymentUseCase;
  readonly getPayment: GetPaymentUseCase;
  readonly idempotency: IdempotentExecutor<StoredResponse>;
}

function send(reply: FastifyReply, response: StoredResponse): FastifyReply {
  if (response.statusCode >= 400) reply.type('application/problem+json');
  return reply.status(response.statusCode).send(response.body);
}

export function registerPaymentRoutes(
  app: FastifyInstance,
  deps: PaymentRouteDependencies,
): void {
  app.post<{ Body: CreatePaymentBody; Headers: IdempotencyHeaders }>(
    '/v1/payments',
    {
      schema: {
        body: createPaymentBodySchema,
        headers: idempotencyHeadersSchema,
      },
    },
    async (request, reply) => {
      const { bookingId, amount, paymentMethod } = request.body;
      const key = `charge:${request.headers['idempotency-key']}`;
      const response = await deps.idempotency.execute(key, async () => {
        const result = await deps.createPayment.execute({
          bookingId,
          amount: Money.of(amount.amount, amount.currency),
          paymentMethod,
        });
        return result.ok
          ? { statusCode: 201, body: toPaymentResponse(result.value) }
          : toStoredProblem(result.error);
      });
      return send(reply, response);
    },
  );

  app.get<{ Params: PaymentIdParams }>(
    '/v1/payments/:paymentId',
    { schema: { params: paymentIdParamsSchema } },
    async (request, reply) => {
      const result = await deps.getPayment.execute(request.params.paymentId);
      return send(
        reply,
        result.ok
          ? { statusCode: 200, body: toPaymentResponse(result.value) }
          : toStoredProblem(result.error),
      );
    },
  );

  app.post<{
    Params: PaymentIdParams;
    Body: RefundBody | null;
    Headers: IdempotencyHeaders;
  }>(
    '/v1/payments/:paymentId/refunds',
    {
      schema: {
        params: paymentIdParamsSchema,
        body: refundBodySchema,
        headers: idempotencyHeadersSchema,
      },
    },
    async (request, reply) => {
      const { paymentId } = request.params;
      const amount = request.body?.amount;
      const key = `refund:${paymentId}:${request.headers['idempotency-key']}`;
      const response = await deps.idempotency.execute(key, async () => {
        const result = await deps.refundPayment.execute({
          paymentId,
          ...(amount
            ? { amount: Money.of(amount.amount, amount.currency) }
            : {}),
        });
        return result.ok
          ? { statusCode: 201, body: toRefundResponse(result.value) }
          : toStoredProblem(result.error);
      });
      return send(reply, response);
    },
  );
}

const toStoredProblem = (
  error: Parameters<typeof toProblem>[0],
): StoredResponse => {
  const problem = toProblem(error);
  return { statusCode: problem.status, body: problem };
};
