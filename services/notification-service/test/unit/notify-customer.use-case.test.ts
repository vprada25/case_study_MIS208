import { beforeEach, describe, expect, it } from 'vitest';
import { NotifyCustomerUseCase } from '../../src/application/notify-customer.use-case.js';
import { InMemoryNotificationLog } from '../../src/infrastructure/persistence/in-memory-notification-log.js';
import {
  confirmedEvent,
  FakeEmailSender,
  FixedClock,
  SequentialIdGenerator,
} from '../support/test-doubles.js';

describe('NotifyCustomerUseCase', () => {
  let log: InMemoryNotificationLog;
  let sender: FakeEmailSender;
  let notifyCustomer: NotifyCustomerUseCase;

  beforeEach(() => {
    log = new InMemoryNotificationLog();
    sender = new FakeEmailSender();
    notifyCustomer = new NotifyCustomerUseCase(
      log,
      sender,
      new FixedClock(),
      new SequentialIdGenerator(),
    );
  });

  it('e-mails the customer and records the notification', async () => {
    const outcome = await notifyCustomer.execute(confirmedEvent());

    expect(outcome).toBe('SENT');
    expect(sender.sent).toHaveLength(1);
    expect(sender.sent[0]?.to).toBe('ana.gomez@example.com');
    expect(await log.findByBooking('BKG-20270115-0001')).toMatchObject([
      { notificationId: 'NTF-1', eventId: 'evt-1', channel: 'EMAIL' },
    ]);
  });

  it('sends one e-mail even if the event is delivered twice', async () => {
    const outcomes = await Promise.all([
      notifyCustomer.execute(confirmedEvent()),
      notifyCustomer.execute(confirmedEvent()),
    ]);

    expect(outcomes.sort()).toEqual(['DUPLICATE', 'SENT']);
    expect(sender.sent).toHaveLength(1);
  });

  it('records nothing when the e-mail cannot be sent', async () => {
    sender.failing = true;

    await expect(notifyCustomer.execute(confirmedEvent())).rejects.toThrow();
    expect(await log.findByEventId('evt-1')).toBeUndefined();
  });
});
