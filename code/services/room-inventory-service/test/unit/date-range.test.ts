import { describe, expect, it } from 'vitest';
import { DateRange } from '../../src/domain/date-range.js';
import { utcDate } from '../support/test-doubles.js';

const range = (checkIn: string, checkOut: string) =>
  DateRange.create(utcDate(checkIn), utcDate(checkOut));

describe('DateRange', () => {
  it('counts the nights of a stay', () => {
    const result = range('2027-01-15', '2027-01-18');
    expect(result.ok && result.value.nights()).toBe(3);
  });

  it('rejects a check-out on or before the check-in', () => {
    const result = range('2027-01-15', '2027-01-15');
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error.code).toBe('INVALID_DATE_RANGE');
  });

  it('accepts 30 nights and rejects 31', () => {
    expect(range('2027-01-01', '2027-01-31').ok).toBe(true);
    expect(range('2027-01-01', '2027-02-01').ok).toBe(false);
  });

  it.each([
    ['2027-01-10', '2027-01-15', false], // ends the day the other starts
    ['2027-01-14', '2027-01-16', true],
    ['2027-01-16', '2027-01-17', true], // inside
    ['2027-01-18', '2027-01-20', false], // starts the day the other ends
  ])('stay %s to %s overlaps 15-18 January: %s', (from, to, expected) => {
    const booked = range('2027-01-15', '2027-01-18');
    const other = range(from, to);
    if (!booked.ok || !other.ok) throw new Error('invalid test data');
    expect(booked.value.overlaps(other.value)).toBe(expected);
  });
});
