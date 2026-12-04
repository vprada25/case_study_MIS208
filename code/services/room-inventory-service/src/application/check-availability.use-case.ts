import {
  failure,
  success,
  type Money,
  type Result,
} from '@hotel-booking/shared-kernel';
import { DateRange } from '../domain/date-range.js';
import {
  HotelNotFoundError,
  type InvalidDateRangeError,
} from '../domain/inventory-errors.js';
import { findFreeRooms } from '../domain/room-allocation.js';
import type { Clock, InventoryCatalog, RoomHoldRepository } from './ports.js';

export interface CheckAvailabilityQuery {
  readonly hotelId: string;
  readonly checkIn: Date;
  readonly checkOut: Date;
  readonly guests: number;
}

export interface AvailableRoomType {
  readonly roomTypeId: string;
  readonly name: string;
  readonly capacity: number;
  readonly availableRooms: number;
  readonly nightlyRate: Money;
  readonly totalPrice: Money;
}

export interface Availability {
  readonly hotelId: string;
  readonly stay: DateRange;
  readonly roomTypes: readonly AvailableRoomType[];
}

export type CheckAvailabilityError = InvalidDateRangeError | HotelNotFoundError;

/** Room types with at least one free room for the stay and its price. */
export class CheckAvailabilityUseCase {
  constructor(
    private readonly catalog: InventoryCatalog,
    private readonly holds: RoomHoldRepository,
    private readonly clock: Clock,
  ) {}

  async execute(
    query: CheckAvailabilityQuery,
  ): Promise<Result<Availability, CheckAvailabilityError>> {
    const stay = DateRange.create(query.checkIn, query.checkOut);
    if (!stay.ok) return stay;

    const hotel = await this.catalog.findHotel(query.hotelId);
    if (!hotel) return failure(new HotelNotFoundError(query.hotelId));

    const now = this.clock.now();
    const holds = await this.holds.findByHotel(query.hotelId);
    const roomTypes = await this.catalog.findRoomTypes(query.hotelId);
    const available: AvailableRoomType[] = [];

    for (const roomType of roomTypes) {
      if (roomType.capacity < query.guests) continue;
      const rooms = await this.catalog.findRooms(
        query.hotelId,
        roomType.roomTypeId,
      );
      const freeRooms = findFreeRooms(rooms, holds, stay.value, now);
      if (freeRooms.length === 0) continue;
      available.push({
        roomTypeId: roomType.roomTypeId,
        name: roomType.name,
        capacity: roomType.capacity,
        availableRooms: freeRooms.length,
        nightlyRate: roomType.nightlyRate,
        totalPrice: roomType.nightlyRate.times(stay.value.nights()),
      });
    }

    return success({
      hotelId: query.hotelId,
      stay: stay.value,
      roomTypes: available,
    });
  }
}
