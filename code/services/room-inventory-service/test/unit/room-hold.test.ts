import { Money } from '@hotel-booking/shared-kernel';
import { describe, expect, it } from 'vitest';
import { DateRange } from '../../src/domain/date-range.js';
import { RoomHold } from '../../src/domain/room-hold.js';
import { utcDate } from '../support/test-doubles.js';

const PLACED_AT = new Date('2027-01-01T12:00:00.000Z');
const minutesAfterPlacing = (minutes: number) =>
  new Date(PLACED_AT.getTime() + minutes * 60_000);

function placeHold(): RoomHold {
  const stay = DateRange.create(utcDate('2027-01-15'), utcDate('2027-01-18'));
  if (!stay.ok) throw new Error('invalid test data');
  return RoomHold.place({
    holdId: 'HLD-1',
    bookingId: 'BKG-1',
    hotelId: 'HTL-BOG-01',
    roomTypeId: 'DOUBLE-STD',
    roomNumber: '301',
    stay: stay.value,
    totalPrice: Money.of(780_000, 'COP'),
    now: PLACED_AT,
  });
}

describe('RoomHold', () => {
  it('expires 10 minutes after being placed', () => {
    const hold = placeHold();
    expect(hold.statusAt(minutesAfterPlacing(9))).toBe('HELD');
    expect(hold.statusAt(minutesAfterPlacing(10))).toBe('EXPIRED');
    expect(hold.blocksRoom(minutesAfterPlacing(10))).toBe(false);
  });

  it('can be confirmed while held, and confirming again is harmless', () => {
    const hold = placeHold();
    expect(hold.confirm(minutesAfterPlacing(5)).ok).toBe(true);
    expect(hold.confirm(minutesAfterPlacing(5)).ok).toBe(true);
    expect(hold.statusAt(minutesAfterPlacing(60))).toBe('CONFIRMED');
  });

  it('cannot be confirmed once expired', () => {
    const result = placeHold().confirm(minutesAfterPlacing(11));
    expect(!result.ok && result.error.code).toBe('HOLD_NOT_ACTIVE');
  });

  it('cannot be confirmed once released', () => {
    const hold = placeHold();
    hold.release();
    expect(hold.confirm(minutesAfterPlacing(1)).ok).toBe(false);
    expect(hold.blocksRoom(minutesAfterPlacing(1))).toBe(false);
  });

  it('stores the expiry only for unconfirmed holds past their time', () => {
    const expiring = placeHold();
    expect(expiring.expire(minutesAfterPlacing(5))).toBe(false);
    expect(expiring.expire(minutesAfterPlacing(10))).toBe(true);
    expect(expiring.recordedStatus).toBe('EXPIRED');

    const confirmed = placeHold();
    confirmed.confirm(minutesAfterPlacing(1));
    expect(confirmed.expire(minutesAfterPlacing(30))).toBe(false);
  });
});
