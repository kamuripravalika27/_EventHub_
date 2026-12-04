process.env.NODE_ENV = 'test';

const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const request = require('supertest');
const EmbeddedPostgres =
  require('embedded-postgres').default || require('embedded-postgres');

const app = require('../app');
const db = require('../config/db');
const { runMigrations } = require('../config/migrate');
const { runExpirySweep } = require('../jobs/holdExpiryWorker');

let embeddedPg = null;
const testPgDir = path.resolve(__dirname, '../../.embedded-pg-test');

async function resetDatabase() {
  await db.query(`
    TRUNCATE TABLE
      booking_seats,
      hold_seats,
      bookings,
      holds,
      event_seats,
      events,
      users
    RESTART IDENTITY CASCADE;
  `);
}

async function registerAndLogin({ name, email, password = 'Password123!', role = 'user' }) {
  const res = await request(app).post('/api/auth/register').send({
    name,
    email,
    password,
    role,
  });
  assert.equal(res.status, 201, `Expected 201 registering ${email}, got ${res.status}: ${JSON.stringify(res.body)}`);
  return {
    user: res.body.data.user,
    token: res.body.data.token,
  };
}

async function assertInventoryReconciled(eventId) {
  const { rows: evRows } = await db.query(
    `SELECT capacity FROM events WHERE id = $1`,
    [eventId]
  );
  assert.equal(evRows.length, 1);
  const capacity = evRows[0].capacity;

  const { rows: seatCounts } = await db.query(
    `SELECT
       COUNT(*) FILTER (WHERE status = 'available')::int AS available,
       COUNT(*) FILTER (WHERE status = 'held')::int AS held,
       COUNT(*) FILTER (WHERE status = 'booked')::int AS booked,
       COUNT(*)::int AS total
     FROM event_seats
     WHERE event_id = $1`,
    [eventId]
  );
  const sc = seatCounts[0];
  assert.equal(sc.total, capacity, 'Total seat rows must equal event capacity');
  assert.equal(sc.available + sc.held + sc.booked, capacity, 'All seats must sum to capacity');

  const { rows: aggRows } = await db.query(
    `SELECT
       COALESCE((SELECT SUM(seat_count) FROM holds WHERE event_id = $1 AND status = 'active' AND expires_at > NOW()), 0)::int AS active_holds,
       COALESCE((SELECT SUM(seat_count) FROM bookings WHERE event_id = $1 AND status = 'confirmed'), 0)::int AS confirmed_bookings`,
    [eventId]
  );
  const agg = aggRows[0];
  assert.equal(sc.held, agg.active_holds, 'Held seats must equal sum of active holds');
  assert.equal(sc.booked, agg.confirmed_bookings, 'Booked seats must equal sum of confirmed bookings');
  assert.equal(
    sc.available,
    capacity - agg.active_holds - agg.confirmed_bookings,
    'Available Seats = Total Capacity - Active Holds - Confirmed Bookings'
  );
}

describe('EventHub Full-Stack Concurrency & Booking Guarantees', () => {
  before(async () => {
    if (process.env.TEST_DATABASE_URL) {
      db.setPool(db.createPool(process.env.TEST_DATABASE_URL));
      await runMigrations();
      return;
    }

    fs.rmSync(testPgDir, { recursive: true, force: true });
    embeddedPg = new EmbeddedPostgres({
      databaseDir: testPgDir,
      user: 'postgres',
      password: 'eventhub_test',
      port: 55432,
      persistent: false,
    });
    await embeddedPg.initialise();
    await embeddedPg.start();
    await embeddedPg.createDatabase('eventhub_test');

    const testPool = db.createPool(
      'postgresql://postgres:eventhub_test@localhost:55432/eventhub_test'
    );
    db.setPool(testPool);
    await runMigrations(testPool);
  });

  after(async () => {
    await db.closePool();
    if (embeddedPg) {
      await embeddedPg.stop();
      fs.rmSync(testPgDir, { recursive: true, force: true });
    }
  });

  beforeEach(async () => {
    await resetDatabase();
  });

  it('1. Registers users/organisers, hashes passwords, prevents duplicates, and enforces JWT/roles', async () => {
    const regUser = await request(app).post('/api/auth/register').send({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'Secret123!',
      role: 'user',
    });
    assert.equal(regUser.status, 201);
    assert.ok(regUser.body.data.token);
    assert.equal(regUser.body.data.user.role, 'user');
    assert.equal(regUser.body.data.user.password_hash, undefined);

    // Duplicate email rejected
    const dup = await request(app).post('/api/auth/register').send({
      name: 'Alice Clone',
      email: 'ALICE@example.com',
      password: 'Secret123!',
    });
    assert.equal(dup.status, 409);

    // Wrong password rejected
    const badLogin = await request(app).post('/api/auth/login').send({
      email: 'alice@example.com',
      password: 'WrongPassword',
    });
    assert.equal(badLogin.status, 401);

    // Valid login succeeds
    const goodLogin = await request(app).post('/api/auth/login').send({
      email: 'alice@example.com',
      password: 'Secret123!',
    });
    assert.equal(goodLogin.status, 200);
    assert.ok(goodLogin.body.data.token);

    // Regular user cannot create events
    const forbiddenCreate = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${goodLogin.body.data.token}`)
      .send({
        name: 'Unauthorized Event',
        event_date: '2027-06-15T19:00:00Z',
        venue: 'Hall A',
        capacity: 10,
      });
    assert.equal(forbiddenCreate.status, 403);
  });

  it('2. Organisers can create, update, browse, search, filter, and delete events with exact seat generation', async () => {
    const org1 = await registerAndLogin({ name: 'Org One', email: 'org1@example.com', role: 'organiser' });
    const org2 = await registerAndLogin({ name: 'Org Two', email: 'org2@example.com', role: 'organiser' });

    const createRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${org1.token}`)
      .send({
        name: 'Jazz Night Live',
        description: 'Live quartet performance',
        event_date: '2027-08-20T20:00:00Z',
        venue: 'Blue Note Club',
        capacity: 15,
        category: 'Music',
      });
    assert.equal(createRes.status, 201);
    const event = createRes.body.data.event;
    assert.equal(event.capacity, 15);
    assert.equal(event.available_seats, 15);
    assert.equal(event.seats.length, 15);
    assert.equal(event.seats[0].seat_label, 'A1');
    assert.equal(event.seats[14].seat_label, 'B5');

    // Another event on a different date
    await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${org2.token}`)
      .send({
        name: 'Cloud Architecture Con',
        description: 'Infra conference',
        event_date: '2027-09-10T09:00:00Z',
        venue: 'Tech Center',
        capacity: 25,
        category: 'Tech',
      });

    // Search by name
    const searchRes = await request(app).get('/api/events?search=Jazz');
    assert.equal(searchRes.status, 200);
    assert.equal(searchRes.body.data.events.length, 1);
    assert.equal(searchRes.body.data.events[0].name, 'Jazz Night Live');

    // Filter by date
    const dateRes = await request(app).get('/api/events?date=2027-09-10');
    assert.equal(dateRes.status, 200);
    assert.equal(dateRes.body.data.events.length, 1);
    assert.equal(dateRes.body.data.events[0].name, 'Cloud Architecture Con');

    // Org2 cannot update or delete Org1's event
    const badUpdate = await request(app)
      .put(`/api/events/${event.id}`)
      .set('Authorization', `Bearer ${org2.token}`)
      .send({ venue: 'Hijacked Venue' });
    assert.equal(badUpdate.status, 403);

    // Org1 updates venue and expands capacity
    const goodUpdate = await request(app)
      .put(`/api/events/${event.id}`)
      .set('Authorization', `Bearer ${org1.token}`)
      .send({ venue: 'Blue Note Main Stage', capacity: 20 });
    assert.equal(goodUpdate.status, 200);
    assert.equal(goodUpdate.body.data.event.capacity, 20);
    assert.equal(goodUpdate.body.data.event.seats.length, 20);
    await assertInventoryReconciled(event.id);

    // Org1 deletes event
    const delRes = await request(app)
      .delete(`/api/events/${event.id}`)
      .set('Authorization', `Bearer ${org1.token}`);
    assert.equal(delRes.status, 200);

    const getDeleted = await request(app).get(`/api/events/${event.id}`);
    assert.equal(getDeleted.status, 404);
  });

  it('3. Exact seat-level holds prevent overlapping seat selection and insufficient seat requests', async () => {
    const org = await registerAndLogin({ name: 'Org', email: 'org@example.com', role: 'organiser' });
    const u1 = await registerAndLogin({ name: 'User 1', email: 'u1@example.com' });
    const u2 = await registerAndLogin({ name: 'User 2', email: 'u2@example.com' });

    const evRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${org.token}`)
      .send({
        name: 'Intimate Acoustic Set',
        event_date: '2027-07-01T19:00:00Z',
        venue: 'Studio 4',
        capacity: 5,
      });
    const eventId = evRes.body.data.event.id;

    // User 1 holds exact seats A1 and A3
    const hold1 = await request(app)
      .post(`/api/events/${eventId}/holds`)
      .set('Authorization', `Bearer ${u1.token}`)
      .send({ seatLabels: ['A1', 'A3'] });
    assert.equal(hold1.status, 201);
    assert.equal(hold1.body.data.hold.seat_count, 2);
    assert.deepEqual(
      hold1.body.data.hold.seats.map((s) => s.seat_label),
      ['A1', 'A3']
    );
    assert.ok(hold1.body.data.hold.remaining_seconds > 100);

    // User 2 tries to hold A3 and A4 -> rejected because A3 is held
    const overlap = await request(app)
      .post(`/api/events/${eventId}/holds`)
      .set('Authorization', `Bearer ${u2.token}`)
      .send({ seatLabels: ['A3', 'A4'] });
    assert.equal(overlap.status, 409);

    // User 2 tries to hold 4 seats when only 3 remain -> rejected
    const insufficient = await request(app)
      .post(`/api/events/${eventId}/holds`)
      .set('Authorization', `Bearer ${u2.token}`)
      .send({ seatCount: 4 });
    assert.equal(insufficient.status, 409);

    // User 2 successfully holds remaining A2, A4, A5 by count
    const hold2 = await request(app)
      .post(`/api/events/${eventId}/holds`)
      .set('Authorization', `Bearer ${u2.token}`)
      .send({ seatCount: 3 });
    assert.equal(hold2.status, 201);
    assert.deepEqual(
      hold2.body.data.hold.seats.map((s) => s.seat_label),
      ['A2', 'A4', 'A5']
    );

    await assertInventoryReconciled(eventId);
  });

  it('4. CRITICAL TEST (G1): Simultaneous requests for the last 1 seat allow exactly ONE winner', async () => {
    const org = await registerAndLogin({ name: 'Org', email: 'org@example.com', role: 'organiser' });
    const evRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${org.token}`)
      .send({
        name: 'One Seat VIP Experience',
        event_date: '2027-10-01T18:00:00Z',
        venue: 'VIP Lounge',
        capacity: 1,
      });
    const eventId = evRes.body.data.event.id;

    // Create 12 concurrent users competing for the single seat A1
    const users = await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        registerAndLogin({ name: `Racer ${i}`, email: `racer${i}@example.com` })
      )
    );

    const results = await Promise.all(
      users.map((u, idx) =>
        request(app)
          .post(`/api/events/${eventId}/holds`)
          .set('Authorization', `Bearer ${u.token}`)
          .send(idx % 2 === 0 ? { seatLabels: ['A1'] } : { seatCount: 1 })
      )
    );

    const successes = results.filter((r) => r.status === 201);
    const conflicts = results.filter((r) => r.status === 409);

    assert.equal(successes.length, 1, 'Exactly one concurrent request must win the last seat');
    assert.equal(conflicts.length, 11, 'All other 11 concurrent requests must receive 409 Conflict');
    assert.equal(successes[0].body.data.hold.seats[0].seat_label, 'A1');

    await assertInventoryReconciled(eventId);
  });

  it('5. Idempotent confirmation (G3): repeated & concurrent identical keys return the same booking without duplicates', async () => {
    const org = await registerAndLogin({ name: 'Org', email: 'org@example.com', role: 'organiser' });
    const user = await registerAndLogin({ name: 'Buyer', email: 'buyer@example.com' });

    const evRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${org.token}`)
      .send({
        name: 'Tech Gala',
        event_date: '2027-11-12T19:00:00Z',
        venue: 'Grand Hall',
        capacity: 10,
      });
    const eventId = evRes.body.data.event.id;

    const holdRes = await request(app)
      .post(`/api/events/${eventId}/holds`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ seatLabels: ['A4', 'A5'] });
    const holdId = holdRes.body.data.hold.id;

    // Missing idempotency key -> 400
    const missingKey = await request(app)
      .post(`/api/holds/${holdId}/confirm`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({});
    assert.equal(missingKey.status, 400);

    // Fire 5 simultaneous confirm requests with the exact same idempotency key
    const idemKey = 'confirm-req-unique-001';
    const concurrentConfirms = await Promise.all(
      Array.from({ length: 5 }, () =>
        request(app)
          .post(`/api/holds/${holdId}/confirm`)
          .set('Authorization', `Bearer ${user.token}`)
          .set('Idempotency-Key', idemKey)
          .send({})
      )
    );

    const bookingIds = new Set(
      concurrentConfirms.map((r) => {
        assert.ok([200, 201].includes(r.status), `Unexpected status ${r.status}`);
        return r.body.data.booking.id;
      })
    );
    assert.equal(bookingIds.size, 1, 'All identical-key requests must return the same booking ID');

    // Sequential replay returns 200 and same booking
    const replay = await request(app)
      .post(`/api/holds/${holdId}/confirm`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ idempotency_key: idemKey });
    assert.equal(replay.status, 200);
    assert.equal(replay.body.idempotentReplay, true);
    assert.equal(replay.body.data.booking.id, [...bookingIds][0]);
    assert.deepEqual(
      replay.body.data.booking.seats.map((s) => s.seat_label),
      ['A4', 'A5']
    );

    // Different idempotency key on already-confirmed hold -> 409
    const differentKey = await request(app)
      .post(`/api/holds/${holdId}/confirm`)
      .set('Authorization', `Bearer ${user.token}`)
      .set('Idempotency-Key', 'different-key-999')
      .send({});
    assert.equal(differentKey.status, 409);

    // Verify exactly 1 booking row exists in PostgreSQL
    const { rows: countRows } = await db.query(
      `SELECT COUNT(*)::int AS cnt FROM bookings WHERE hold_id = $1`,
      [holdId]
    );
    assert.equal(countRows[0].cnt, 1);
    await assertInventoryReconciled(eventId);
  });

  it('6. Automatic hold expiration (G2) releases seats via background worker and lazy expiration-on-read', async () => {
    const org = await registerAndLogin({ name: 'Org', email: 'org@example.com', role: 'organiser' });
    const u1 = await registerAndLogin({ name: 'User 1', email: 'u1@example.com' });
    const u2 = await registerAndLogin({ name: 'User 2', email: 'u2@example.com' });

    const evRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${org.token}`)
      .send({
        name: 'Expiration Test Event',
        event_date: '2027-12-01T20:00:00Z',
        venue: 'Hall B',
        capacity: 3,
      });
    const eventId = evRes.body.data.event.id;

    // User 1 holds A1
    const h1 = await request(app)
      .post(`/api/events/${eventId}/holds`)
      .set('Authorization', `Bearer ${u1.token}`)
      .send({ seatLabels: ['A1'] });
    const h1Id = h1.body.data.hold.id;

    // Fast-forward h1 past its 2-minute TTL
    await db.query(
      `UPDATE holds SET expires_at = NOW() - interval '10 seconds' WHERE id = $1`,
      [h1Id]
    );

    // Background worker expires it without any user refreshing
    const expiredIds = await runExpirySweep();
    assert.ok(expiredIds.includes(h1Id));

    // Confirming expired hold is rejected (410 Gone)
    const confirmExpired = await request(app)
      .post(`/api/holds/${h1Id}/confirm`)
      .set('Authorization', `Bearer ${u1.token}`)
      .set('Idempotency-Key', 'expired-try-1')
      .send({});
    assert.equal(confirmExpired.status, 410);

    // User 2 can now hold A1!
    const h2 = await request(app)
      .post(`/api/events/${eventId}/holds`)
      .set('Authorization', `Bearer ${u2.token}`)
      .send({ seatLabels: ['A1'] });
    assert.equal(h2.status, 201);
    const h2Id = h2.body.data.hold.id;

    // Fast-forward h2 as well and test lazy expiration during confirm without running worker
    await db.query(
      `UPDATE holds SET expires_at = NOW() - interval '5 seconds' WHERE id = $1`,
      [h2Id]
    );
    const lazyConfirm = await request(app)
      .post(`/api/holds/${h2Id}/confirm`)
      .set('Authorization', `Bearer ${u2.token}`)
      .set('Idempotency-Key', 'lazy-expired-try')
      .send({});
    assert.equal(lazyConfirm.status, 410);

    // Verify event now shows all 3 seats available
    const evAfter = await request(app).get(`/api/events/${eventId}`);
    assert.equal(evAfter.body.data.event.available_seats, 3);
    await assertInventoryReconciled(eventId);
  });

  it('7. Ownership security (G4), cancellations, double-cancellation protection, and inventory reconciliation (G5)', async () => {
    const org = await registerAndLogin({ name: 'Org', email: 'org@example.com', role: 'organiser' });
    const owner = await registerAndLogin({ name: 'Owner', email: 'owner@example.com' });
    const intruder = await registerAndLogin({ name: 'Intruder', email: 'intruder@example.com' });

    const evRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${org.token}`)
      .send({
        name: 'Security & Cancel Gala',
        event_date: '2027-12-15T20:00:00Z',
        venue: 'Grand Theater',
        capacity: 6,
      });
    const eventId = evRes.body.data.event.id;

    // Owner holds A1, A2
    const holdARes = await request(app)
      .post(`/api/events/${eventId}/holds`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ seatLabels: ['A1', 'A2'] });
    const holdAId = holdARes.body.data.hold.id;

    // Intruder cannot read, cancel, or confirm Owner's hold
    assert.equal(
      (await request(app).get(`/api/holds/${holdAId}`).set('Authorization', `Bearer ${intruder.token}`)).status,
      403
    );
    assert.equal(
      (await request(app).delete(`/api/holds/${holdAId}`).set('Authorization', `Bearer ${intruder.token}`)).status,
      403
    );
    assert.equal(
      (
        await request(app)
          .post(`/api/holds/${holdAId}/confirm`)
          .set('Authorization', `Bearer ${intruder.token}`)
          .set('Idempotency-Key', 'steal-1')
          .send({})
      ).status,
      403
    );

    // Owner cancels hold A -> seats A1, A2 released
    const cancelHold = await request(app)
      .delete(`/api/holds/${holdAId}`)
      .set('Authorization', `Bearer ${owner.token}`);
    assert.equal(cancelHold.status, 200);
    assert.equal(cancelHold.body.data.hold.status, 'cancelled');

    // Duplicate hold cancellation rejected
    const dupCancelHold = await request(app)
      .delete(`/api/holds/${holdAId}`)
      .set('Authorization', `Bearer ${owner.token}`);
    assert.equal(dupCancelHold.status, 409);

    // Owner creates new hold for A1, A2, A3 and confirms it
    const holdBRes = await request(app)
      .post(`/api/events/${eventId}/holds`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ seatLabels: ['A1', 'A2', 'A3'] });
    const bookingRes = await request(app)
      .post(`/api/holds/${holdBRes.body.data.hold.id}/confirm`)
      .set('Authorization', `Bearer ${owner.token}`)
      .set('Idempotency-Key', 'book-b-1')
      .send({});
    assert.equal(bookingRes.status, 201);
    const bookingId = bookingRes.body.data.booking.id;

    // Intruder cannot read or cancel Owner's booking
    assert.equal(
      (await request(app).get(`/api/bookings/${bookingId}`).set('Authorization', `Bearer ${intruder.token}`)).status,
      403
    );
    assert.equal(
      (await request(app).delete(`/api/bookings/${bookingId}`).set('Authorization', `Bearer ${intruder.token}`)).status,
      403
    );

    // Intruder's dashboard must be empty
    const intruderDash = await request(app)
      .get('/api/bookings/my')
      .set('Authorization', `Bearer ${intruder.token}`);
    assert.equal(intruderDash.status, 200);
    assert.equal(intruderDash.body.data.confirmedBookings.length, 0);
    assert.equal(intruderDash.body.data.activeHolds.length, 0);

    // Owner cancels confirmed booking -> seats released
    const cancelBooking = await request(app)
      .delete(`/api/bookings/${bookingId}`)
      .set('Authorization', `Bearer ${owner.token}`);
    assert.equal(cancelBooking.status, 200);
    assert.equal(cancelBooking.body.data.booking.status, 'cancelled');

    // Duplicate booking cancellation rejected
    const dupCancelBooking = await request(app)
      .delete(`/api/bookings/${bookingId}`)
      .set('Authorization', `Bearer ${owner.token}`);
    assert.equal(dupCancelBooking.status, 409);

    // Owner dashboard shows cancelled hold, cancelled booking, and 0 active holds
    const ownerDash = await request(app)
      .get('/api/bookings/my')
      .set('Authorization', `Bearer ${owner.token}`);
    assert.equal(ownerDash.status, 200);
    assert.equal(ownerDash.body.data.cancelledHolds.length, 1);
    assert.equal(ownerDash.body.data.cancelledBookings.length, 1);
    assert.equal(ownerDash.body.data.confirmedBookings.length, 0);

    // Reconcile inventory: all 6 seats must be available again!
    const evFinal = await request(app).get(`/api/events/${eventId}`);
    assert.equal(evFinal.body.data.event.available_seats, 6);
    await assertInventoryReconciled(eventId);
  });
});
