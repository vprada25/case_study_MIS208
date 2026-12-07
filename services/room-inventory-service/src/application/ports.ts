import type { Hotel, Room, RoomType } from '../domain/catalog.js';
import type { RoomHold } from '../domain/room-hold.js';

/** Read access to hotels, room types, rates and rooms. */
export interface InventoryCatalog {
  findHotel(hotelId: string): Promise<Hotel | undefined>;
  findRoomTypes(hotelId: string): Promise<readonly RoomType[]>;
  findRoomType(
    hotelId: string,
    roomTypeId: string,
  ): Promise<RoomType | undefined>;
  findRooms(hotelId: string, roomTypeId: string): Promise<readonly Room[]>;
}

export interface RoomHoldRepository {
  save(hold: RoomHold): Promise<void>;
  findById(holdId: string): Promise<RoomHold | undefined>;
  findByHotel(hotelId: string): Promise<readonly RoomHold[]>;
  findHeld(): Promise<readonly RoomHold[]>;
}

/** Source of the current time, replaceable in tests. */
export interface Clock {
  now(): Date;
}

export interface IdGenerator {
  next(prefix: string): string;
}
