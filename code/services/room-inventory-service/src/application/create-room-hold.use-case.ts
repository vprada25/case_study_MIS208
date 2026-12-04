import { failure, success, type Result } from '@hotel-booking/shared-kernel';
import { DateRange } from '../domain/date-range.js';
import {
  GuestsExceedCapacityError,
  HotelNotFoundError,
  RoomNotAvailableError,
  RoomTypeNotFoundError,
  type InvalidDateRangeError,
} from '../domain/inventory-errors.js';
import { findFreeRooms } from '../domain/room-allocation.js';
import { RoomHold } from '../domain/room-hold.js';
import type { KeyedLock } from './keyed-lock.js';
import type {
  Clock,
  IdGenerator,
  InventoryCatalog,
  RoomHoldRepository,
} from './ports.js';

export interface CreateRoomHoldCommand {
  readonly hotelId: string;
  readonly roomTypeId: string;
  readonly checkIn: Date;
  readonly checkOut: Date;
  readonly guests: number;
  readonly bookingId: string;
}

export type CreateRoomHoldError =
  | InvalidDateRangeError
  | HotelNotFoundError
  | RoomTypeNotFoundError
  | GuestsExceedCapacityError
  | RoomNotAvailableError;

const isoDate = (date: Date): string => date.toISOString().slice(0, 10);

/** First step of the booking saga: lock one free room and fix its price. */
export class CreateRoomHoldUseCase {
  constructor(
    private readonly catalog: InventoryCatalog,
    private readonly holds: RoomHoldRepository,
    private readonly lock: KeyedLock,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
  ) {}

  async execute(
    command: CreateRoomHoldCommand,
  ): Promise<Result<RoomHold, CreateRoomHoldError>> {
    const stay = DateRange.create(command.checkIn, command.checkOut);
    if (!stay.ok) return stay;

    const { hotelId, roomTypeId } = command;
    if (!(await this.catalog.findHotel(hotelId))) {
      return failure(new HotelNotFoundError(hotelId));
    }
    const roomType = await this.catalog.findRoomType(hotelId, roomTypeId);
    if (!roomType) {
      return failure(new RoomTypeNotFoundError(hotelId, roomTypeId));
    }
    if (command.guests > roomType.capacity) {
      return failure(
        new GuestsExceedCapacityError(roomTypeId, roomType.capacity),
      );
    }

    // Reading free rooms and saving the hold must not interleave.
    return this.lock.run(hotelId, async () => {
      const now = this.clock.now();
      const holds = await this.holds.findByHotel(hotelId);

      // Idempotent for saga retries: one active hold per booking.
      const existing = holds.find(
        (hold) => hold.bookingId === command.bookingId && hold.blocksRoom(now),
      );
      if (existing) return success(existing);

      const rooms = await this.catalog.findRooms(hotelId, roomTypeId);
      const [room] = findFreeRooms(rooms, holds, stay.value, now);
      if (!room) {
        return failure(
          new RoomNotAvailableError(
            roomTypeId,
            isoDate(command.checkIn),
            isoDate(command.checkOut),
          ),
        );
      }

      const hold = RoomHold.place({
        holdId: this.ids.next('HLD'),
        bookingId: command.bookingId,
        hotelId,
        roomTypeId,
        roomNumber: room.roomNumber,
        stay: stay.value,
        totalPrice: roomType.nightlyRate.times(stay.value.nights()),
        now,
      });
      await this.holds.save(hold);
      return success(hold);
    });
  }
}
