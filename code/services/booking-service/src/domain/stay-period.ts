import { failure, success, type Result } from '@hotel-booking/shared-kernel';
import { InvalidStayError } from './booking-errors.js';

const MS_PER_NIGHT = 86_400_000;
export const MAX_NIGHTS = 30;

export class StayPeriod {
  private constructor(
    readonly checkIn: Date,
    readonly checkOut: Date,
  ) {}

  static create(
    checkIn: Date,
    checkOut: Date,
    today: Date,
  ): Result<StayPeriod, InvalidStayError> {
    if (checkIn < today) {
      return failure(new InvalidStayError('checkIn is in the past'));
    }
    if (checkOut <= checkIn) {
      return failure(new InvalidStayError('checkOut must follow checkIn'));
    }
    const stay = new StayPeriod(checkIn, checkOut);
    if (stay.nights() > MAX_NIGHTS) {
      return failure(new InvalidStayError(`max ${MAX_NIGHTS} nights`));
    }
    return success(stay);
  }

  nights(): number {
    const diff = this.checkOut.getTime() - this.checkIn.getTime();
    return Math.round(diff / MS_PER_NIGHT);
  }
}
