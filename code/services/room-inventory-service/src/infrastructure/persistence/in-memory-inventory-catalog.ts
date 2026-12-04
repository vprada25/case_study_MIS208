import type { InventoryCatalog } from '../../application/ports.js';
import type { Hotel, Room, RoomType } from '../../domain/catalog.js';
import type { InventorySeed } from './inventory-seed.js';

export class InMemoryInventoryCatalog implements InventoryCatalog {
  constructor(private readonly seed: InventorySeed) {}

  async findHotel(hotelId: string): Promise<Hotel | undefined> {
    return this.seed.hotels.find((hotel) => hotel.hotelId === hotelId);
  }

  async findRoomTypes(hotelId: string): Promise<readonly RoomType[]> {
    return this.seed.roomTypes.filter((type) => type.hotelId === hotelId);
  }

  async findRoomType(
    hotelId: string,
    roomTypeId: string,
  ): Promise<RoomType | undefined> {
    return this.seed.roomTypes.find(
      (type) => type.hotelId === hotelId && type.roomTypeId === roomTypeId,
    );
  }

  async findRooms(
    hotelId: string,
    roomTypeId: string,
  ): Promise<readonly Room[]> {
    return this.seed.rooms.filter(
      (room) => room.hotelId === hotelId && room.roomTypeId === roomTypeId,
    );
  }
}
