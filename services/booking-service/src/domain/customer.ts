import { failure, success, type Result } from '@hotel-booking/shared-kernel';
import { InvalidCustomerError } from './booking-errors.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Who the booking is for. Immutable value object. */
export class Customer {
  private constructor(
    readonly fullName: string,
    readonly email: string,
  ) {}

  static create(
    fullName: string,
    email: string,
  ): Result<Customer, InvalidCustomerError> {
    const name = fullName.trim();
    if (name.length < 3 || name.length > 120) {
      return failure(new InvalidCustomerError('fullName needs 3-120 chars'));
    }
    if (!EMAIL_PATTERN.test(email)) {
      return failure(new InvalidCustomerError('email is not valid'));
    }
    return success(new Customer(name, email.toLowerCase()));
  }

  toJSON(): { fullName: string; email: string } {
    return { fullName: this.fullName, email: this.email };
  }
}
