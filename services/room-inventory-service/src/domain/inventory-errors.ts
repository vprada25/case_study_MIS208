import { DomainError } from '@hotel-booking/shared-kernel';

export class InvalidDateRangeError extends DomainError {
  readonly code = 'INVALID_DATE_RANGE';
}

export class GuestsExceedCapacityError extends DomainError {
  readonly code = 'GUESTS_EXCEED_CAPACITY';

  constructor(roomTypeId: string, capacity: number) {
    super(`A ${roomTypeId} room accepts at most ${capacity} guests.`);
  }
}

export class RoomNotAvailableError extends DomainError {
  readonly code = 'ROOM_NOT_AVAILABLE';

  constructor(roomTypeId: string, checkIn: string, checkOut: string) {
    super(`No ${roomTypeId} room is free between ${checkIn} and ${checkOut}.`);
  }
}

export class HotelNotFoundError extends DomainError {
  readonly code = 'HOTEL_NOT_FOUND';

  constructor(hotelId: string) {
    super(`Hotel ${hotelId} does not exist.`);
  }
}

export class RoomTypeNotFoundError extends DomainError {
  readonly code = 'ROOM_TYPE_NOT_FOUND';

  constructor(hotelId: string, roomTypeId: string) {
    super(`Hotel ${hotelId} has no room type ${roomTypeId}.`);
  }
}

export class HoldNotFoundError extends DomainError {
  readonly code = 'HOLD_NOT_FOUND';

  constructor(holdId: string) {
    super(`Room hold ${holdId} does not exist.`);
  }
}

export class HoldNotActiveError extends DomainError {
  readonly code = 'HOLD_NOT_ACTIVE';

  constructor(holdId: string, status: string) {
    super(`Room hold ${holdId} cannot be confirmed: it is ${status}.`);
  }
}
