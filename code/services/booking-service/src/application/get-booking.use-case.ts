import { failure, success, type Result } from '@hotel-booking/shared-kernel';
import { BookingNotFoundError } from '../domain/booking-errors.js';
import type { Booking } from '../domain/booking.js';
import type { BookingRepository } from './ports.js';

export class GetBookingUseCase {
  constructor(private readonly bookings: BookingRepository) {}

  async execute(
    bookingId: string,
  ): Promise<Result<Booking, BookingNotFoundError>> {
    const booking = await this.bookings.findById(bookingId);
    return booking
      ? success(booking)
      : failure(new BookingNotFoundError(bookingId));
  }
}
