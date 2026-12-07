import {
  failure,
  success,
  type Money,
  type Result,
} from '@hotel-booking/shared-kernel';
import type { DateRange } from './date-range.js';
import { HoldNotActiveError } from './inventory-errors.js';

/** A hold that is not confirmed within this time frees the room. */
export const HOLD_TTL_MS = 10 * 60 * 1000;

export type RoomHoldStatus = 'HELD' | 'CONFIRMED' | 'RELEASED' | 'EXPIRED';

export interface PlaceRoomHoldProps {
  readonly holdId: string;
  readonly bookingId: string;
  readonly hotelId: string;
  readonly roomTypeId: string;
  readonly roomNumber: string;
  readonly stay: DateRange;
  readonly totalPrice: Money;
  readonly now: Date;
}

/** Temporary lock of one room for a stay while a booking is completed. */
export class RoomHold {
  private constructor(
    readonly holdId: string,
    readonly bookingId: string,
    readonly hotelId: string,
    readonly roomTypeId: string,
    readonly roomNumber: string,
    readonly stay: DateRange,
    readonly totalPrice: Money,
    readonly expiresAt: Date,
    private status: RoomHoldStatus,
  ) {}

  static place(props: PlaceRoomHoldProps): RoomHold {
    return new RoomHold(
      props.holdId,
      props.bookingId,
      props.hotelId,
      props.roomTypeId,
      props.roomNumber,
      props.stay,
      props.totalPrice,
      new Date(props.now.getTime() + HOLD_TTL_MS),
      'HELD',
    );
  }

  /** Status as last stored, without applying the expiry time. */
  get recordedStatus(): RoomHoldStatus {
    return this.status;
  }

  /** Status seen at a given moment: an unconfirmed hold ends up EXPIRED. */
  statusAt(now: Date): RoomHoldStatus {
    if (this.status === 'HELD' && now >= this.expiresAt) {
      return 'EXPIRED';
    }
    return this.status;
  }

  /** Whether the room is unavailable to others because of this hold. */
  blocksRoom(now: Date): boolean {
    const status = this.statusAt(now);
    return status === 'HELD' || status === 'CONFIRMED';
  }

  /** Idempotent: confirming a confirmed hold succeeds again. */
  confirm(now: Date): Result<void, HoldNotActiveError> {
    const status = this.statusAt(now);
    if (status === 'CONFIRMED') {
      return success(undefined);
    }
    if (status !== 'HELD') {
      return failure(new HoldNotActiveError(this.holdId, status));
    }
    this.status = 'CONFIRMED';
    return success(undefined);
  }

  /** Idempotent: used by saga compensations and cancellations. */
  release(): void {
    this.status = 'RELEASED';
  }

  /** Persists the EXPIRED status; returns true if the hold just expired. */
  expire(now: Date): boolean {
    if (this.status === 'HELD' && now >= this.expiresAt) {
      this.status = 'EXPIRED';
      return true;
    }
    return false;
  }
}
