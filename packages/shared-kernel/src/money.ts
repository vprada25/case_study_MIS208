import { DomainError } from './domain-error.js';

const CURRENCY_PATTERN = /^[A-Z]{3}$/;

export class InvalidMoneyError extends DomainError {
  readonly code = 'INVALID_MONEY';
}

export interface MoneyDto {
  readonly amount: number;
  readonly currency: string;
}

/** Amount in a given ISO 4217 currency. Immutable value object. */
export class Money {
  private constructor(
    readonly amount: number,
    readonly currency: string,
  ) {}

  static of(amount: number, currency: string): Money {
    if (!Number.isFinite(amount) || amount < 0) {
      throw new InvalidMoneyError(`invalid amount: ${amount}`);
    }
    if (!CURRENCY_PATTERN.test(currency)) {
      throw new InvalidMoneyError(`invalid currency: ${currency}`);
    }
    return new Money(Math.round(amount * 100) / 100, currency);
  }

  times(factor: number): Money {
    return Money.of(this.amount * factor, this.currency);
  }

  plus(other: Money): Money {
    this.assertSameCurrency(other);
    return Money.of(this.amount + other.amount, this.currency);
  }

  /** Throws if the result would be negative. */
  minus(other: Money): Money {
    this.assertSameCurrency(other);
    return Money.of(this.amount - other.amount, this.currency);
  }

  isZero(): boolean {
    return this.amount === 0;
  }

  equals(other: Money): boolean {
    return this.amount === other.amount && this.currency === other.currency;
  }

  toJSON(): MoneyDto {
    return { amount: this.amount, currency: this.currency };
  }

  private assertSameCurrency(other: Money): void {
    if (other.currency !== this.currency) {
      throw new InvalidMoneyError(
        `cannot combine ${this.currency} with ${other.currency}`,
      );
    }
  }
}
