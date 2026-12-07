import type { RoomHoldRepository } from '../../application/ports.js';
import type { RoomHold } from '../../domain/room-hold.js';

/** Development adapter; a database adapter implements the same port. */
export class InMemoryRoomHoldRepository implements RoomHoldRepository {
  private readonly holds = new Map<string, RoomHold>();

  async save(hold: RoomHold): Promise<void> {
    this.holds.set(hold.holdId, hold);
  }

  async findById(holdId: string): Promise<RoomHold | undefined> {
    return this.holds.get(holdId);
  }

  async findByHotel(hotelId: string): Promise<readonly RoomHold[]> {
    return [...this.holds.values()].filter((h) => h.hotelId === hotelId);
  }

  async findHeld(): Promise<readonly RoomHold[]> {
    return [...this.holds.values()].filter(
      (hold) => hold.recordedStatus === 'HELD',
    );
  }
}
