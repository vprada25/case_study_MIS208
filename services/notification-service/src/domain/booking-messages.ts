import type { MoneyDto } from '@hotel-booking/shared-kernel';
import type {
  BookingCancelledPayload,
  BookingConfirmedPayload,
  BookingFailedPayload,
  BookingStatusEvent,
} from './booking-events.js';

export interface MessageContent {
  readonly subject: string;
  readonly body: string;
}

/** Customer-facing reasons; internal error codes are never shown. */
const FAILURE_REASONS: Readonly<Record<string, string>> = {
  PAYMENT_DECLINED: 'el banco rechazó el pago',
  ROOM_NOT_AVAILABLE: 'no quedan habitaciones de ese tipo para esas fechas',
  HOLD_NOT_ACTIVE: 'el tiempo para completar la reserva terminó',
  SAGA_TIMEOUT: 'no pudimos completar la reserva a tiempo',
};

const formatMoney = (money: MoneyDto): string =>
  new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: money.currency,
    maximumFractionDigits: 0,
  }).format(money.amount);

function confirmed(payload: BookingConfirmedPayload): MessageContent {
  return {
    subject: `Reserva ${payload.bookingId} confirmada`,
    body: [
      `Hola, ${payload.customer.fullName}:`,
      `Tu reserva en ${payload.hotelId} está confirmada.`,
      `Habitación ${payload.roomNumber}, del ${payload.checkIn} al ` +
        `${payload.checkOut} (${payload.nights} noches).`,
      `Total pagado: ${formatMoney(payload.totalPrice)}.`,
      'La cancelación es gratuita hasta 48 horas antes de la llegada.',
    ].join('\n'),
  };
}

function cancelled(payload: BookingCancelledPayload): MessageContent {
  const refund = payload.refundAmount
    ? `Te devolvimos ${formatMoney(payload.refundAmount)}.`
    : 'Por la política de cancelación, esta vez no hay reembolso.';
  return {
    subject: `Reserva ${payload.bookingId} cancelada`,
    body: [
      `Hola, ${payload.customer.fullName}:`,
      `Cancelamos tu reserva en ${payload.hotelId} del ${payload.checkIn}.`,
      refund,
    ].join('\n'),
  };
}

function failed(payload: BookingFailedPayload): MessageContent {
  const reason =
    FAILURE_REASONS[payload.reason] ?? 'ocurrió un problema técnico';
  return {
    subject: `No pudimos completar la reserva ${payload.bookingId}`,
    body: [
      `Hola, ${payload.customer.fullName}:`,
      `Tu reserva en ${payload.hotelId} no se completó: ${reason}.`,
      'No se realizó ningún cobro. Puedes intentarlo de nuevo.',
    ].join('\n'),
  };
}

/** Message the customer receives for each booking status. */
export function composeMessage(event: BookingStatusEvent): MessageContent {
  switch (event.eventName) {
    case 'BookingConfirmed':
      return confirmed(event.payload);
    case 'BookingCancelled':
      return cancelled(event.payload);
    case 'BookingFailed':
      return failed(event.payload);
  }
}
