import { randomUUID } from 'node:crypto';
import Link from 'next/link';
import { BookingForm } from '../../components/booking-form';
import { hotelName } from '../../config/hotels';
import {
  formatDate,
  formatMoney,
  problemMessage,
  roomTypeLabel,
} from '../../domain/booking';
import { checkAvailability } from '../../infrastructure/gateway/gateway-client';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function BookPage({
  searchParams,
}: {
  readonly searchParams: SearchParams;
}) {
  const params = await searchParams;
  const value = (name: string): string => {
    const raw = params[name];
    return typeof raw === 'string' ? raw : '';
  };
  const query = {
    hotelId: value('hotelId'),
    checkIn: value('checkIn'),
    checkOut: value('checkOut'),
    guests: Number(value('guests') || 1),
  };
  const roomTypeId = value('roomTypeId');

  // The price is read again: availability may have changed since the search.
  const availability = await checkAvailability(query);
  const room = availability.ok
    ? availability.data.roomTypes.find((r) => r.roomTypeId === roomTypeId)
    : undefined;

  if (!availability.ok || !room) {
    return (
      <section className="card">
        <h1>Habitación no disponible</h1>
        <p>
          {availability.ok
            ? problemMessage('ROOM_NOT_AVAILABLE')
            : problemMessage(availability.problem.code)}
        </p>
        <Link href="/">Volver a buscar</Link>
      </section>
    );
  }

  return (
    <div className="columns">
      <section className="card summary">
        <h1>Confirma tu reserva</h1>
        <dl>
          <dt>Hotel</dt>
          <dd>{hotelName(query.hotelId)}</dd>
          <dt>Habitación</dt>
          <dd>{roomTypeLabel(roomTypeId)}</dd>
          <dt>Fechas</dt>
          <dd>
            {formatDate(query.checkIn)} al {formatDate(query.checkOut)}
          </dd>
          <dt>Huéspedes</dt>
          <dd>{query.guests}</dd>
          <dt>Total</dt>
          <dd className="total">{formatMoney(room.totalPrice)}</dd>
        </dl>
        <p className="muted">
          Cancelación gratuita hasta 48 horas antes de la llegada.
        </p>
      </section>
      <BookingForm
        hotelId={query.hotelId}
        roomTypeId={roomTypeId}
        checkIn={query.checkIn}
        checkOut={query.checkOut}
        guests={query.guests}
        idempotencyKey={randomUUID()}
      />
    </div>
  );
}
