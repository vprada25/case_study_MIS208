import type { FastifyBaseLogger } from 'fastify';
import type { EmailMessage, EmailSender } from '../../application/ports.js';

/**
 * Simulated e-mail channel: writes the message to the service log. A real
 * adapter (SMTP, Amazon SES, SendGrid...) implements the same port.
 */
export class LogEmailSender implements EmailSender {
  constructor(private readonly logger: FastifyBaseLogger) {}

  async send(message: EmailMessage): Promise<void> {
    this.logger.info(
      { to: message.to, subject: message.subject, body: message.body },
      'e-mail sent (simulated)',
    );
  }
}
