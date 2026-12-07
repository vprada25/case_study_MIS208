import Link from 'next/link';
import { HOTELS, hotelName } from '../config/hotels';
import {
  addDays,
  formatDate,
  formatMoney,
  problemMessage,
  roomTypeLabel,
} from '../domain/booking';
import { checkAvailability } from '../infrastructure/gateway/gateway-client';
import { SubmitButton } from '../components/submit-button';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const param = (value: string | string[] | undefined): string | undefined =>
  typeof value === 'string' && value !== '' ? value : undefined;

export default async function SearchPage({
  searchParams,
}: {
  readonly searchParams: SearchParams;
}) {
  const params = await searchParams;
  const today = new Date().toISOString().slice(0, 10);
  const hotelId = param(params['hotelId']);
  const checkIn = param(params['checkIn']) ?? addDays(today, 30);
  const checkOut = param(params['checkOut']) ?? addDays(checkIn, 2);
  const guests = Number(param(params['guests']) ?? 2);

  const result = hotelId
    ? await checkAvailability({ hotelId, checkIn, checkOut, guests })
    : undefined;

  return (
    <>
      <section className="hero">
        <h1>Reserva tu habitación</h1>
        <p>Disponibilidad y precios en tiempo real en nuestros hoteles.</p>
      </section>

      <form className="card search" method="get">
        <label>
          Hotel
          <select name="hotelId" defaultValue={hotelId ?? HOTELS[0]?.hotelId}>
            {HOTELS.map((hotel) => (
              <option key={hotel.hotelId} value={hotel.hotelId}>
                {hotel.name} ({hotel.city})
              </option>
            ))}
          </select>
        </label>
        <label>
          Llegada
          <input
            type="date"
            name="checkIn"
            defaultValue={checkIn}
            min={today}
          />
        </label>
        <label>
          Salida
          <input type="date" name="checkOut" defaultValue={checkOut} />
        </label>
        <label>
          Huéspedes
          <input
            type="number"
            name="guests"
            min={1}
            max={8}
            defaultValue={guests}
          />
        </label>
        <SubmitButton label="Buscar" pendingLabel="Buscando…" />
      </form>

      {result && !result.ok && (
        <p className="alert error" role="alert">
          {problemMessage(result.problem.code)}
        </p>
      )}

      {result?.ok && (
        <section>
          <h2>
            {hotelName(result.data.hotelId)} · {formatDate(result.data.checkIn)}{' '}
            al {formatDate(result.data.checkOut)} ({result.data.nights}{' '}
            {result.data.nights === 1 ? 'noche' : 'noches'})
          </h2>
          {result.data.roomTypes.length === 0 ? (
            <p className="alert">
              No hay habitaciones disponibles para {guests} huéspedes en esas
              fechas.
            </p>
          ) : (
            <ul className="results">
              {result.data.roomTypes.map((room) => {
                const book = new URLSearchParams({
                  hotelId: result.data.hotelId,
                  roomTypeId: room.roomTypeId,
                  checkIn: result.data.checkIn,
                  checkOut: result.data.checkOut,
                  guests: String(guests),
                });
                return (
                  <li key={room.roomTypeId} className="card room">
                    <div>
                      <h3>{roomTypeLabel(room.roomTypeId)}</h3>
                      <p className="muted">
                        Hasta {room.capacity}{' '}
                        {room.capacity === 1 ? 'huésped' : 'huéspedes'} ·{' '}
                        {room.availableRooms}{' '}
                        {room.availableRooms === 1
                          ? 'habitación disponible'
                          : 'habitaciones disponibles'}
                      </p>
                    </div>
                    <div className="price">
                      <span className="muted">
                        {formatMoney(room.nightlyRate)} / noche
                      </span>
                      <strong>{formatMoney(room.totalPrice)}</strong>
                      <Link className="button primary" href={`/book?${book}`}>
                        Reservar
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </>
  );
}
