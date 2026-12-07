import { describe, expect, it } from 'vitest';
import {
  addDays,
  formatMoney,
  isFreeCancellation,
  problemMessage,
  roomTypeLabel,
  statusLabel,
} from '../../src/domain/booking';

describe('booking presentation rules', () => {
  it('formats Colombian pesos without decimals', () => {
    expect(formatMoney({ amount: 780_000, currency: 'COP' })).toMatch(
      /^\$\s?780\.000$/,
    );
  });

  it('applies the 48-hour free cancellation policy of the contract', () => {
    const checkIn = '2027-01-15';
    expect(isFreeCancellation(checkIn, new Date('2027-01-13T00:00:00Z'))).toBe(
      true,
    );
    expect(isFreeCancellation(checkIn, new Date('2027-01-13T00:00:01Z'))).toBe(
      false,
    );
  });

  it('turns API error codes into messages for the customer', () => {
    expect(problemMessage('PAYMENT_DECLINED')).toContain('rechazó el pago');
    expect(problemMessage('SOMETHING_NEW')).toBe(
      'Ocurrió un error inesperado. Intenta de nuevo.',
    );
  });

  it('labels statuses and room types in Spanish', () => {
    expect(statusLabel('FAILED')).toBe('No completada');
    expect(roomTypeLabel('SUITE-FAM')).toBe('Suite familiar');
    expect(roomTypeLabel('UNKNOWN')).toBe('UNKNOWN');
  });

  it('adds days across month ends', () => {
    expect(addDays('2027-01-30', 3)).toBe('2027-02-02');
  });
});
