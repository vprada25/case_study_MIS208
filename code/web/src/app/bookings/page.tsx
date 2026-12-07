import { findBooking } from '../actions';
import { SubmitButton } from '../../components/submit-button';

export default function FindBookingPage() {
  return (
    <section className="card narrow">
      <h1>Consulta tu reserva</h1>
      <form action={findBooking} className="form">
        <label>
          Código de reserva
          <input
            name="bookingId"
            required
            placeholder="BKG-20270115-3F9A2C"
            autoComplete="off"
          />
        </label>
        <SubmitButton label="Consultar" pendingLabel="Consultando…" />
      </form>
    </section>
  );
}
