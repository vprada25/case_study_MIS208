import { Money } from '@hotel-booking/shared-kernel';
import type { Hotel, Room, RoomType } from '../../domain/catalog.js';

export interface InventorySeed {
  readonly hotels: readonly Hotel[];
  readonly roomTypes: readonly RoomType[];
  readonly rooms: readonly Room[];
}

interface RoomTypeTemplate {
  readonly roomTypeId: string;
  readonly name: string;
  readonly capacity: number;
  readonly nightlyRate: number;
  readonly floor: number;
}

const ROOM_TYPES: readonly RoomTypeTemplate[] = [
  {
    roomTypeId: 'SINGLE-STD',
    name: 'Standard single room',
    capacity: 1,
    nightlyRate: 180_000,
    floor: 1,
  },
  {
    roomTypeId: 'DOUBLE-STD',
    name: 'Standard double room',
    capacity: 2,
    nightlyRate: 260_000,
    floor: 3,
  },
  {
    roomTypeId: 'SUITE-FAM',
    name: 'Family suite',
    capacity: 4,
    nightlyRate: 520_000,
    floor: 5,
  },
];

const HOTELS: readonly (Hotel & { readonly roomsPerType: number })[] = [
  {
    hotelId: 'HTL-BOG-01',
    name: 'Hotel Bogotá Centro',
    city: 'Bogotá',
    roomsPerType: 6,
  },
  {
    hotelId: 'HTL-MDE-01',
    name: 'Hotel Medellín Poblado',
    city: 'Medellín',
    roomsPerType: 4,
  },
  {
    hotelId: 'HTL-CTG-01',
    name: 'Hotel Cartagena Mar',
    city: 'Cartagena',
    roomsPerType: 3,
  },
];

/** Demo data for development and tests: 3 hotels, 3 room types each. */
export function createDefaultSeed(): InventorySeed {
  const roomTypes: RoomType[] = [];
  const rooms: Room[] = [];
  for (const { roomsPerType, ...hotel } of HOTELS) {
    for (const template of ROOM_TYPES) {
      roomTypes.push({
        hotelId: hotel.hotelId,
        roomTypeId: template.roomTypeId,
        name: template.name,
        capacity: template.capacity,
        nightlyRate: Money.of(template.nightlyRate, 'COP'),
      });
      for (let index = 1; index <= roomsPerType; index += 1) {
        rooms.push({
          hotelId: hotel.hotelId,
          roomTypeId: template.roomTypeId,
          roomNumber: `${template.floor}${String(index).padStart(2, '0')}`,
        });
      }
    }
  }
  return {
    hotels: HOTELS.map(({ hotelId, name, city }) => ({ hotelId, name, city })),
    roomTypes,
    rooms,
  };
}
