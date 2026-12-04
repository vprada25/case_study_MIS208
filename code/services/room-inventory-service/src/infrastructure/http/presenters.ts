import type { MoneyDto } from '@hotel-booking/shared-kernel';
import type { Availability } from '../../application/check-availability.use-case.js';
import type { RoomHold, RoomHoldStatus } from '../../domain/room-hold.js';

/** Contract dates are calendar days (YYYY-MM-DD) interpreted in UTC. */
export const parseDate = (value: string): Date =>
  new Date(`${value}T00:00:00.000Z`);

export const formatDate = (date: Date): string =>
  date.toISOString().slice(0, 10);

export interface RoomHoldResponse {
  readonly holdId: string;
  readonly bookingId: string;
  readonly hotelId: string;
  readonly roomNumber: string;
  readonly checkIn: string;
  readonly checkOut: string;
  readonly totalPrice: MoneyDto;
  readonly status: RoomHoldStatus;
  readonly expiresAt: string;
}

export function toRoomHoldResponse(
  hold: RoomHold,
  now: Date,
): RoomHoldResponse {
  return {
    holdId: hold.holdId,
    bookingId: hold.bookingId,
    hotelId: hold.hotelId,
    roomNumber: hold.roomNumber,
    checkIn: formatDate(hold.stay.checkIn),
    checkOut: formatDate(hold.stay.checkOut),
    totalPrice: hold.totalPrice.toJSON(),
    status: hold.statusAt(now),
    expiresAt: hold.expiresAt.toISOString(),
  };
}

export function toAvailabilityResponse(availability: Availability) {
  return {
    hotelId: availability.hotelId,
    checkIn: formatDate(availability.stay.checkIn),
    checkOut: formatDate(availability.stay.checkOut),
    nights: availability.stay.nights(),
    roomTypes: availability.roomTypes.map((roomType) => ({
      roomTypeId: roomType.roomTypeId,
      name: roomType.name,
      capacity: roomType.capacity,
      availableRooms: roomType.availableRooms,
      nightlyRate: roomType.nightlyRate.toJSON(),
      totalPrice: roomType.totalPrice.toJSON(),
    })),
  };
}
