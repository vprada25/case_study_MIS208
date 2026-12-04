import type { Room } from './catalog.js';
import type { DateRange } from './date-range.js';
import type { RoomHold } from './room-hold.js';

/**
 * Rooms with no active hold or confirmed allocation overlapping the stay.
 * Business rule: a room never has two overlapping stays.
 */
export function findFreeRooms(
  rooms: readonly Room[],
  holds: readonly RoomHold[],
  stay: DateRange,
  now: Date,
): Room[] {
  const busyRooms = new Set(
    holds
      .filter((hold) => hold.blocksRoom(now) && hold.stay.overlaps(stay))
      .map((hold) => hold.roomNumber),
  );
  return rooms.filter((room) => !busyRooms.has(room.roomNumber));
}
