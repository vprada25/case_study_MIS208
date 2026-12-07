import { failure, success, type Result } from '@hotel-booking/shared-kernel';
import { InvalidDateRangeError } from './inventory-errors.js';

const MS_PER_NIGHT = 86_400_000;
export const MAX_NIGHTS = 30;

/** Nights between a check-in and a check-out date (UTC calendar days). */
export class DateRange {
  private constructor(
    readonly checkIn: Date,
    readonly checkOut: Date,
  ) {}

  static create(
    checkIn: Date,
    checkOut: Date,
  ): Result<DateRange, InvalidDateRangeError> {
    if (checkOut <= checkIn) {
      return failure(
        new InvalidDateRangeError('checkOut must be after checkIn.'),
      );
    }
    const range = new DateRange(checkIn, checkOut);
    if (range.nights() > MAX_NIGHTS) {
      return failure(
        new InvalidDateRangeError(`A stay cannot exceed ${MAX_NIGHTS} nights.`),
      );
    }
    return success(range);
  }

  nights(): number {
    const diff = this.checkOut.getTime() - this.checkIn.getTime();
    return Math.round(diff / MS_PER_NIGHT);
  }

  /** Two stays overlap if they share at least one night. */
  overlaps(other: DateRange): boolean {
    return this.checkIn < other.checkOut && other.checkIn < this.checkOut;
  }
}
