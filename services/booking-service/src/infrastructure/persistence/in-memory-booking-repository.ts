import type { BookingRepository } from '../../application/ports.js';
import type { Booking } from '../../domain/booking.js';

export class InMemoryBookingRepository implements BookingRepository {
  private readonly bookings = new Map<string, Booking>();

  async save(booking: Booking): Promise<void> {
    this.bookings.set(booking.id, booking);
  }

  async findById(bookingId: string): Promise<Booking | undefined> {
    return this.bookings.get(bookingId);
  }

  async findPendingCreatedBefore(instant: Date): Promise<Booking[]> {
    return [...this.bookings.values()].filter(
      (booking) => booking.status === 'PENDING' && booking.createdAt < instant,
    );
  }
}
