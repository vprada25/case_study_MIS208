import { describe, expect, it } from 'vitest';
import { composeMessage } from '../../src/domain/booking-messages.js';
import {
  cancelledEvent,
  confirmedEvent,
  failedEvent,
} from '../support/test-doubles.js';

describe('composeMessage', () => {
  it('confirms the room, the dates and the amount paid', () => {
    const message = composeMessage(confirmedEvent());

    expect(message.subject).toBe('Reserva BKG-20270115-0001 confirmada');
    expect(message.body).toContain('Habitación 305');
    expect(message.body).toContain('del 2027-01-15 al 2027-01-18 (3 noches)');
    expect(message.body).toMatch(/Total pagado: \$\s?780\.000/);
  });

  it('tells whether a cancellation was refunded', () => {
    expect(composeMessage(cancelledEvent(true)).body).toMatch(
      /Te devolvimos \$\s?780\.000/,
    );
    expect(composeMessage(cancelledEvent(false)).body).toContain(
      'no hay reembolso',
    );
  });

  it('explains a failure without exposing internal error codes', () => {
    const declined = composeMessage(failedEvent('PAYMENT_DECLINED'));
    const unknown = composeMessage(failedEvent('DEPENDENCY_UNAVAILABLE'));

    expect(declined.body).toContain('el banco rechazó el pago');
    expect(unknown.body).toContain('ocurrió un problema técnico');
    expect(unknown.body).not.toContain('DEPENDENCY_UNAVAILABLE');
  });
});
