import Link from 'next/link';
import { submitCancellation } from '../../actions';
import { StatusBadge } from '../../../components/status-badge';
import { SubmitButton } from '../../../components/submit-button';
import { hotelName } from '../../../config/hotels';
import {
  formatDate,
  formatMoney,
  isFreeCancellation,
  problemMessage,
  roomTypeLabel,
  type Booking,
} from '../../../domain/booking';
import { getBooking } from '../../../infrastructure/gateway/gateway-client';
import {
  notificationLogEnabled,
  sentNotifications,
} from '../../../infrastructure/notifications/notification-log';

type Params = Promise<{ bookingId: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function Outcome({
  booking,
  params,
}: {
  readonly booking: Booking;
  readonly params: Record<string, string | string[] | undefined>;
}) {
  if (typeof params['error'] === 'string') {
    return (
      <p className="alert error" role="alert">
        {problemMessage(params['error'])}
      </p>
    );
  }
  if (params['cancelled'] && booking.status === 'CANCELLED') {
    return <p className="alert success">Tu reserva fue cancelada.</p>;
  }
  if (params['created'] && booking.status === 'CONFIRMED') {
    return (
      <p className="alert success">
        ¡Listo! Tu reserva está confirmada. Te enviamos la confirmación a{' '}
        {booking.customer.email}.
      </p>
    );
  }
  if (booking.status === 'FAILED') {
    return (
      <p className="alert error">
        {problemMessage(booking.failureReason ?? 'UNEXPECTED_ERROR')}
      </p>
    );
  }
  return null;
}

export default async function BookingPage({
  params,
  searchParams,
}: {
  readonly params: Params;
  readonly searchParams: SearchParams;
}) {
  const { bookingId } = await params;
  const query = await searchParams;
  const result = await getBooking(bookingId);

  if (!result.ok) {
    return (
      <section className="card narrow">
        <h1>Reserva {bookingId}</h1>
        <p className="alert error">{problemMessage(result.problem.code)}</p>
        <Link href="/bookings">Consultar otra reserva</Link>
      </section>
    );
  }

  const booking = result.data;
  const notifications = notificationLogEnabled()
    ? await sentNotifications(booking.bookingId)
    : null;
  const freeCancellation = isFreeCancellation(booking.checkIn, new Date());

  return (
    <>
      <Outcome booking={booking} params={query} />
      <section className="card">
        <div className="title-row">
          <h1>Reserva {booking.bookingId}</h1>
          <StatusBadge status={booking.status} />
        </div>
        <dl>
          <dt>Hotel</dt>
          <dd>{hotelName(booking.hotelId)}</dd>
          <dt>Habitación</dt>
          <dd>
            {roomTypeLabel(booking.roomTypeId)}
            {booking.roomNumber && ` · número ${booking.roomNumber}`}
          </dd>
          <dt>Fechas</dt>
          <dd>
            {formatDate(booking.checkIn)} al {formatDate(booking.checkOut)} (
            {booking.nights} {booking.nights === 1 ? 'noche' : 'noches'})
          </dd>
          <dt>Huéspedes</dt>
          <dd>{booking.guests}</dd>
          <dt>Titular</dt>
          <dd>
            {booking.customer.fullName} · {booking.customer.email}
          </dd>
          {booking.totalPrice && (
            <>
              <dt>Total</dt>
              <dd className="total">{formatMoney(booking.totalPrice)}</dd>
            </>
          )}
          {booking.paymentId && (
            <>
              <dt>Pago</dt>
              <dd>
                <code>{booking.paymentId}</code>
              </dd>
            </>
          )}
          {booking.cancellationReason && (
            <>
              <dt>Motivo de cancelación</dt>
              <dd>{booking.cancellationReason}</dd>
            </>
          )}
        </dl>
      </section>

      {booking.status === 'CONFIRMED' && (
        <section className="card">
          <h2>Cancelar la reserva</h2>
          <p className="muted">
            {freeCancellation
              ? 'Faltan más de 48 horas para tu llegada: recibirás el reembolso completo.'
              : 'Faltan menos de 48 horas para tu llegada: la cancelación no tiene reembolso.'}
          </p>
          <form action={submitCancellation} className="form inline">
            <input type="hidden" name="bookingId" value={booking.bookingId} />
            <input
              name="reason"
              maxLength={200}
              placeholder="Motivo (opcional)"
            />
            <SubmitButton
              label="Cancelar reserva"
              pendingLabel="Cancelando…"
              variant="danger"
            />
          </form>
        </section>
      )}

      {notifications && (
        <section className="card dev">
          <h2>Correos enviados al cliente</h2>
          <p className="muted">
            Herramienta de demostración: lee el servicio interno de
            notificaciones. Los avisos llegan por eventos de RabbitMQ y pueden
            tardar unos segundos; recarga la página si aún no aparecen.
          </p>
          {notifications.length === 0 ? (
            <p>Todavía no hay correos para esta reserva.</p>
          ) : (
            notifications.map((notification) => (
              <article key={notification.notificationId} className="email">
                <header>
                  <strong>{notification.subject}</strong>
                  <span className="muted">
                    {notification.eventName} · para {notification.recipient}
                  </span>
                </header>
                <pre>{notification.body}</pre>
              </article>
            ))
          )}
        </section>
      )}
    </>
  );
}
