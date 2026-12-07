import { describe, expect, it } from 'vitest';
import { InvalidStayError } from '../../src/domain/booking-errors.js';
import { MAX_NIGHTS, StayPeriod } from '../../src/domain/stay-period.js';
import { utcDate } from '../support/test-doubles.js';

const today = utcDate('2027-01-10');

describe('StayPeriod', () => {
  it('counts the nights between check-in and check-out', () => {
    const stay = StayPeriod.create(
      utcDate('2027-01-15'),
      utcDate('2027-01-18'),
      today,
    );

    expect(stay.ok && stay.value.nights()).toBe(3);
  });

  it('accepts a check-in today and a stay of exactly 30 nights', () => {
    const stay = StayPeriod.create(today, utcDate('2027-02-09'), today);

    expect(stay.ok && stay.value.nights()).toBe(MAX_NIGHTS);
  });

  it.each([
    ['a check-in in the past', '2027-01-09', '2027-01-12'],
    ['a check-out on the check-in day', '2027-01-15', '2027-01-15'],
    ['a check-out before the check-in', '2027-01-15', '2027-01-14'],
    ['more than 30 nights', '2027-01-10', '2027-02-10'],
  ])('rejects %s', (_label, checkIn, checkOut) => {
    const stay = StayPeriod.create(utcDate(checkIn), utcDate(checkOut), today);

    expect(stay.ok).toBe(false);
    expect(!stay.ok && stay.error).toBeInstanceOf(InvalidStayError);
    expect(!stay.ok && stay.error.code).toBe('INVALID_DATE_RANGE');
  });
});
