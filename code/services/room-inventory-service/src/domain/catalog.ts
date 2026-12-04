import type { Money } from '@hotel-booking/shared-kernel';

export interface Hotel {
  readonly hotelId: string;
  readonly name: string;
  readonly city: string;
}

export interface RoomType {
  readonly hotelId: string;
  readonly roomTypeId: string;
  readonly name: string;
  readonly capacity: number;
  readonly nightlyRate: Money;
}

export interface Room {
  readonly hotelId: string;
  readonly roomTypeId: string;
  readonly roomNumber: string;
}
