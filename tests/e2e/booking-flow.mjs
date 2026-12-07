// End-to-end test of the whole system through the web app, in a real
// browser. Start everything first (`npm run start:all`, with RabbitMQ for
// the e-mails) and install the browser once: `npx playwright install
// chromium`. Then run `npm run test:e2e`.
import assert from 'node:assert/strict';
import process from 'node:process';
import { URLSearchParams } from 'node:url';
import { chromium } from 'playwright';

const WEB_URL = process.env.WEB_URL ?? 'http://localhost:3005';
// Far-future dates so the run does not collide with earlier bookings.
const year = 2030 + Math.floor(Math.random() * 20);

const browser = await chromium.launch();
const page = await browser.newPage();

async function step(name, run) {
  await run();
  process.stdout.write(`✓ ${name}\n`);
}

/** E-mails arrive through RabbitMQ: reload until they show up. */
async function waitForEmails(count) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    await page.reload();
    if ((await page.locator('.email').count()) >= count) return;
    await page.waitForTimeout(500);
  }
  assert.fail(`expected ${count} e-mails`);
}

async function book(query, card) {
  await page.goto(`${WEB_URL}/book?${new URLSearchParams(query)}`);
  await page.fill('input[name=fullName]', 'Ana Gómez');
  await page.fill('input[name=email]', 'ana.gomez@example.com');
  await page.check(`input[value=${card}]`);
  await page.click('button:has-text("Pagar y reservar")');
  await page.waitForURL(/\/bookings\/BKG-/);
}

try {
  await step('search shows availability and prices', async () => {
    await page.goto(
      `${WEB_URL}/?hotelId=HTL-BOG-01&checkIn=${year}-03-10` +
        `&checkOut=${year}-03-13&guests=2`,
    );
    const rooms = await page.locator('.room h3').allTextContents();
    assert.deepEqual(rooms, ['Habitación doble estándar', 'Suite familiar']);
  });

  await step('a paid booking is confirmed and e-mailed', async () => {
    await book(
      {
        hotelId: 'HTL-BOG-01',
        roomTypeId: 'DOUBLE-STD',
        checkIn: `${year}-03-10`,
        checkOut: `${year}-03-13`,
        guests: '2',
      },
      'tok_visa_approved',
    );
    assert.equal(
      await page.locator('.badge').first().textContent(),
      'Confirmada',
    );
    await waitForEmails(1);
  });

  await step('cancelling refunds and e-mails the customer', async () => {
    await page.click('button:has-text("Cancelar reserva")');
    await page.waitForURL(/cancelled=1/);
    assert.equal(
      await page.locator('.badge').first().textContent(),
      'Cancelada',
    );
    await waitForEmails(2);
  });

  await step('a declined card leaves the booking not completed', async () => {
    await book(
      {
        hotelId: 'HTL-MDE-01',
        roomTypeId: 'SUITE-FAM',
        checkIn: `${year}-04-01`,
        checkOut: `${year}-04-03`,
        guests: '3',
      },
      'tok_card_declined',
    );
    assert.equal(
      await page.locator('.badge').first().textContent(),
      'No completada',
    );
    await waitForEmails(1);
  });

  await step('the system page shows every service UP', async () => {
    await page.goto(`${WEB_URL}/system`);
    const statuses = await page.locator('td .badge').allTextContents();
    assert.deepEqual(statuses, ['UP', 'UP', 'UP', 'UP']);
  });
} finally {
  await browser.close();
}
