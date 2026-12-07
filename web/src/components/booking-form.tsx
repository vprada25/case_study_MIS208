'use client';

import { useActionState } from 'react';
import { submitBooking, type BookingFormState } from '../app/actions';
import { TEST_CARDS } from '../config/hotels';
import { SubmitButton } from './submit-button';

export interface BookingFormProps {
  readonly hotelId: string;
  readonly roomTypeId: string;
  readonly checkIn: string;
  readonly checkOut: string;
  readonly guests: number;
  readonly idempotencyKey: string;
}

export function BookingForm(props: BookingFormProps) {
  const [state, action] = useActionState<BookingFormState, FormData>(
    submitBooking,
    {},
  );
  return (
    <form action={action} className="card form">
      {Object.entries(props).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={String(value)} />
      ))}
      <label>
        Nombre completo
        <input name="fullName" required minLength={3} maxLength={120} />
      </label>
      <label>
        Correo electrónico
        <input name="email" type="email" required />
      </label>
      <fieldset>
        <legend>Pago (proveedor simulado)</legend>
        {TEST_CARDS.map((card, index) => (
          <label key={card.token} className="radio">
            <input
              type="radio"
              name="cardToken"
              value={card.token}
              defaultChecked={index === 0}
            />
            {card.label} <code>{card.token}</code>
          </label>
        ))}
      </fieldset>
      {state.error && (
        <p className="alert error" role="alert">
          {state.error}
          {state.correlationId && (
            <small>Id. de correlación: {state.correlationId}</small>
          )}
        </p>
      )}
      <SubmitButton label="Pagar y reservar" pendingLabel="Procesando…" />
    </form>
  );
}
