/** Messages of the public API (see the services' OpenAPI contracts). */
export interface Money {
  readonly amount: number;
  readonly currency: string;
}

export type BookingStatus = 'PENDING' | 'CONFIRMED' | 'FAILED' | 'CANCELLED';

export interface Booking {
  readonly bookingId: string;
  readonly status: BookingStatus;
  readonly hotelId: string;
  readonly roomTypeId: string;
  readonly roomNumber?: string;
  readonly checkIn: string;
  readonly checkOut: string;
  readonly nights: number;
  readonly guests: number;
  readonly customer: { readonly fullName: string; readonly email: string };
  readonly totalPrice?: Money;
  readonly paymentId?: string;
  readonly failureReason?: string;
  readonly cancellationReason?: string;
  readonly createdAt: string;
}

export interface AvailableRoomType {
  readonly roomTypeId: string;
  readonly name: string;
  readonly capacity: number;
  readonly availableRooms: number;
  readonly nightlyRate: Money;
  readonly totalPrice: Money;
}

export interface Availability {
  readonly hotelId: string;
  readonly checkIn: string;
  readonly checkOut: string;
  readonly nights: number;
  readonly roomTypes: readonly AvailableRoomType[];
}

/** RFC 9457 problem returned by the gateway and the services. */
export interface Problem {
  readonly status: number;
  readonly code: string;
  readonly detail?: string;
  readonly bookingId?: string;
}

const STATUS_LABELS: Readonly<Record<BookingStatus, string>> = {
  PENDING: 'En proceso',
  CONFIRMED: 'Confirmada',
  FAILED: 'No completada',
  CANCELLED: 'Cancelada',
};

export const statusLabel = (status: BookingStatus): string =>
  STATUS_LABELS[status];

const ROOM_TYPE_LABELS: Readonly<Record<string, string>> = {
  'SINGLE-STD': 'Habitación sencilla estándar',
  'DOUBLE-STD': 'Habitación doble estándar',
  'SUITE-FAM': 'Suite familiar',
};

export const roomTypeLabel = (roomTypeId: string): string =>
  ROOM_TYPE_LABELS[roomTypeId] ?? roomTypeId;

const MESSAGES: Readonly<Record<string, string>> = {
  ROOM_NOT_AVAILABLE:
    'Ya no quedan habitaciones de este tipo para esas fechas. Prueba otras fechas u otro tipo de habitación.',
  PAYMENT_DECLINED:
    'El banco rechazó el pago. La habitación se liberó y no se hizo ningún cargo.',
  GUESTS_EXCEED_CAPACITY:
    'El número de huéspedes supera la capacidad de la habitación.',
  INVALID_DATE_RANGE:
    'Las fechas no son válidas: la salida debe ser posterior a la llegada y la estancia de 30 noches como máximo.',
  INVALID_REQUEST: 'Revisa los datos del formulario.',
  HOTEL_NOT_FOUND: 'El hotel no existe.',
  BOOKING_NOT_FOUND: 'No encontramos una reserva con ese código.',
  BOOKING_NOT_CANCELLABLE:
    'Esta reserva ya no puede cancelarse: no está confirmada o la estancia ya empezó.',
  DEPENDENCY_UNAVAILABLE:
    'Uno de nuestros servicios no responde en este momento. Intenta de nuevo en unos minutos.',
  SAGA_TIMEOUT:
    'La reserva no pudo completarse a tiempo y se anuló. No se hizo ningún cargo.',
  RATE_LIMIT_EXCEEDED:
    'Recibimos demasiadas solicitudes. Espera un minuto e intenta de nuevo.',
  UNAUTHENTICATED: 'La aplicación no pudo identificarse ante la API.',
  GATEWAY_UNREACHABLE:
    'No pudimos conectar con el sistema de reservas. Comprueba que el API Gateway está en ejecución.',
};

/** Message for the customer; never shows internal details. */
export const problemMessage = (code: string): string =>
  MESSAGES[code] ?? 'Ocurrió un error inesperado. Intenta de nuevo.';

export function formatMoney(money: Money): string {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: money.currency,
    maximumFractionDigits: 0,
  }).format(money.amount);
}

/** ISO date (YYYY-MM-DD) shown as "15 de enero de 2027". */
export function formatDate(isoDate: string): string {
  return new Intl.DateTimeFormat('es-CO', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${isoDate}T00:00:00Z`));
}

export function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * Cancellation policy of the booking contract: free (full refund) more
 * than 48 hours before check-in; afterwards there is no refund.
 */
export function isFreeCancellation(checkIn: string, now: Date): boolean {
  const checkInTime = new Date(`${checkIn}T00:00:00Z`).getTime();
  return checkInTime - now.getTime() >= 48 * 60 * 60 * 1000;
}
