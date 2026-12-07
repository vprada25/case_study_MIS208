import {
  Money,
  success,
  type MoneyDto,
  type Result,
} from '@hotel-booking/shared-kernel';
import type { RoomInventoryGateway } from '../../application/ports.js';
import type { BookingError } from '../../domain/booking-errors.js';
import type { HoldRequest, RoomHold } from '../../domain/booking.js';
import type { JsonHttpClient } from './json-http-client.js';
import { isSuccess, toRemoteFailure } from './remote-errors.js';

const SERVICE = 'room-inventory-service';

/** Inventory rejections that are part of the booking contract. */
const BUSINESS_CODES: ReadonlySet<string> = new Set([
  'INVALID_DATE_RANGE',
  'GUESTS_EXCEED_CAPACITY',
  'HOTEL_NOT_FOUND',
  'ROOM_TYPE_NOT_FOUND',
  'ROOM_NOT_AVAILABLE',
  'HOLD_NOT_ACTIVE',
]);

interface RoomHoldResponse {
  readonly holdId: string;
  readonly roomNumber: string;
  readonly totalPrice: MoneyDto;
}

const formatDate = (date: Date): string => date.toISOString().slice(0, 10);

/** Adapter for the operations of room-inventory-service (Activity 6). */
export class HttpRoomInventoryGateway implements RoomInventoryGateway {
  constructor(private readonly http: JsonHttpClient) {}

  async holdRoom(
    request: HoldRequest,
  ): Promise<Result<RoomHold, BookingError>> {
    const outcome = await this.http.send({
      method: 'POST',
      path: '/v1/room-holds',
      body: {
        ...request,
        checkIn: formatDate(request.checkIn),
        checkOut: formatDate(request.checkOut),
      },
    });
    if (!isSuccess(outcome) || outcome.kind !== 'response') {
      return toRemoteFailure(SERVICE, outcome, BUSINESS_CODES);
    }
    const hold = outcome.body as RoomHoldResponse;
    return success({
      holdId: hold.holdId,
      roomNumber: hold.roomNumber,
      totalPrice: Money.of(hold.totalPrice.amount, hold.totalPrice.currency),
    });
  }

  async confirmHold(holdId: string): Promise<Result<void, BookingError>> {
    const outcome = await this.http.send({
      method: 'POST',
      path: `/v1/room-holds/${encodeURIComponent(holdId)}/confirm`,
    });
    return isSuccess(outcome)
      ? success(undefined)
      : toRemoteFailure(SERVICE, outcome, BUSINESS_CODES);
  }

  async releaseHold(holdId: string): Promise<Result<void, BookingError>> {
    const outcome = await this.http.send({
      method: 'DELETE',
      path: `/v1/room-holds/${encodeURIComponent(holdId)}`,
    });
    return isSuccess(outcome)
      ? success(undefined)
      : toRemoteFailure(SERVICE, outcome, BUSINESS_CODES);
  }
}
