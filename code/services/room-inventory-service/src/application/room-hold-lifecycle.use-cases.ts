import { failure, success, type Result } from '@hotel-booking/shared-kernel';
import {
  HoldNotFoundError,
  type HoldNotActiveError,
} from '../domain/inventory-errors.js';
import type { RoomHold } from '../domain/room-hold.js';
import type { Clock, RoomHoldRepository } from './ports.js';

/** Saga step after a successful payment: the hold becomes permanent. */
export class ConfirmRoomHoldUseCase {
  constructor(
    private readonly holds: RoomHoldRepository,
    private readonly clock: Clock,
  ) {}

  async execute(
    holdId: string,
  ): Promise<Result<RoomHold, HoldNotFoundError | HoldNotActiveError>> {
    const hold = await this.holds.findById(holdId);
    if (!hold) return failure(new HoldNotFoundError(holdId));

    const confirmed = hold.confirm(this.clock.now());
    if (!confirmed.ok) return confirmed;

    await this.holds.save(hold);
    return success(hold);
  }
}

/** Saga compensation and cancellation: frees the room. Idempotent. */
export class ReleaseRoomHoldUseCase {
  constructor(private readonly holds: RoomHoldRepository) {}

  async execute(holdId: string): Promise<Result<void, HoldNotFoundError>> {
    const hold = await this.holds.findById(holdId);
    if (!hold) return failure(new HoldNotFoundError(holdId));

    hold.release();
    await this.holds.save(hold);
    return success(undefined);
  }
}

/** Periodic job: marks unconfirmed holds past their expiry as EXPIRED. */
export class ExpireRoomHoldsUseCase {
  constructor(
    private readonly holds: RoomHoldRepository,
    private readonly clock: Clock,
  ) {}

  async execute(): Promise<number> {
    const now = this.clock.now();
    let expired = 0;
    for (const hold of await this.holds.findHeld()) {
      if (hold.expire(now)) {
        await this.holds.save(hold);
        expired += 1;
      }
    }
    return expired;
  }
}
