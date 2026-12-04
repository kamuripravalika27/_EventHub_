const db = require('../config/db');
const bookingModel = require('../models/bookingModel');
const holdModel = require('../models/holdModel');
const { AppError } = require('../middleware/errorHandler');

async function confirmHold(user, holdId, idempotencyKey) {
  if (!idempotencyKey || typeof idempotencyKey !== 'string' || !idempotencyKey.trim()) {
    throw new AppError(
      400,
      'Idempotency key is required (via Idempotency-Key header or idempotency_key body field).'
    );
  }
  const cleanKey = idempotencyKey.trim();
  if (cleanKey.length > 255) {
    throw new AppError(400, 'Idempotency key cannot exceed 255 characters.');
  }

  const outcome = await db.withTransaction(async (client) => {
    // Check if an identical key was already processed for this user
    const preExisting = await bookingModel.findByUserAndIdempotencyKey(
      client,
      user.id,
      cleanKey
    );
    if (preExisting) {
      if (preExisting.hold_id !== holdId) {
        throw new AppError(409, 'Idempotency key has already been used for a different hold.');
      }
      const booking = await bookingModel.findByIdWithDetails(preExisting.id, client);
      return { idempotentReplay: true, booking };
    }

    // Lock the hold row to serialize concurrent confirm/cancel/expire requests
    const { rows: holdRows } = await client.query(
      `SELECT *, (status = 'active' AND expires_at <= NOW()) AS is_overdue
       FROM holds
       WHERE id = $1
       FOR UPDATE`,
      [holdId]
    );

    const hold = holdRows[0];
    if (!hold) {
      throw new AppError(404, 'Hold not found.');
    }
    if (hold.user_id !== user.id) {
      throw new AppError(403, 'You can only confirm your own holds.');
    }

    // Re-check idempotency key after acquiring hold lock (handles simultaneous identical-key races)
    const postLockExisting = await bookingModel.findByUserAndIdempotencyKey(
      client,
      user.id,
      cleanKey
    );
    if (postLockExisting) {
      if (postLockExisting.hold_id !== holdId) {
        throw new AppError(409, 'Idempotency key has already been used for a different hold.');
      }
      const booking = await bookingModel.findByIdWithDetails(postLockExisting.id, client);
      return { idempotentReplay: true, booking };
    }

    // Lazily persist expiration if hold is overdue, then reject after commit
    if (hold.is_overdue) {
      await client.query(
        `UPDATE holds SET status = 'expired', updated_at = NOW() WHERE id = $1`,
        [holdId]
      );
      await client.query(
        `UPDATE event_seats
         SET status = 'available', hold_id = NULL
         WHERE hold_id = $1 AND status = 'held'`,
        [holdId]
      );
      return { expiredNow: true };
    }

    if (hold.status === 'expired') {
      throw new AppError(410, 'Hold has expired and cannot be confirmed.');
    }
    if (hold.status === 'cancelled') {
      throw new AppError(409, 'Hold has been cancelled and cannot be confirmed.');
    }
    if (hold.status === 'confirmed') {
      throw new AppError(409, 'Hold has already been confirmed with a different idempotency key.');
    }

    // Ensure event is still active
    const { rows: eventRows } = await client.query(
      `SELECT status FROM events WHERE id = $1`,
      [hold.event_id]
    );
    if (!eventRows[0] || eventRows[0].status !== 'active') {
      throw new AppError(409, 'Event is no longer active.');
    }

    // Lock all held seats belonging to this hold in deterministic order
    const { rows: heldSeats } = await client.query(
      `SELECT id, seat_number, seat_label
       FROM event_seats
       WHERE hold_id = $1 AND status = 'held'
       ORDER BY seat_number ASC
       FOR UPDATE`,
      [holdId]
    );

    if (heldSeats.length !== hold.seat_count) {
      throw new AppError(
        409,
        'Held seat inventory mismatch; cannot confirm this hold.'
      );
    }

    const booking = await bookingModel.create(client, {
      userId: user.id,
      eventId: hold.event_id,
      holdId: hold.id,
      seatCount: hold.seat_count,
      idempotencyKey: cleanKey,
    });

    await bookingModel.attachSeats(
      client,
      booking.id,
      heldSeats.map((s) => s.id)
    );

    await client.query(
      `UPDATE holds SET status = 'confirmed', updated_at = NOW() WHERE id = $1`,
      [holdId]
    );

    const fullBooking = await bookingModel.findByIdWithDetails(booking.id, client);
    return { idempotentReplay: false, booking: fullBooking };
  });

  if (outcome.expiredNow) {
    throw new AppError(410, 'Hold has expired and its seats have been released.');
  }

  return outcome;
}

async function getMyBookings(user) {
  await holdModel.expireOverdueHolds();

  const [holds, bookings] = await Promise.all([
    holdModel.findByUser(user.id),
    bookingModel.findByUser(user.id),
  ]);

  return {
    activeHolds: holds.filter((h) => h.status === 'active'),
    expiredHolds: holds.filter((h) => h.status === 'expired'),
    cancelledHolds: holds.filter((h) => h.status === 'cancelled'),
    confirmedBookings: bookings.filter((b) => b.status === 'confirmed'),
    cancelledBookings: bookings.filter((b) => b.status === 'cancelled'),
    holds,
    bookings,
  };
}

async function getBookingById(user, bookingId) {
  const booking = await bookingModel.findByIdWithDetails(bookingId);
  if (!booking) {
    throw new AppError(404, 'Booking not found.');
  }
  if (booking.user_id !== user.id) {
    throw new AppError(403, 'You are not authorised to view this booking.');
  }
  return booking;
}

async function cancelBooking(user, bookingId) {
  return db.withTransaction(async (client) => {
    const { rows } = await client.query(
      `SELECT * FROM bookings WHERE id = $1 FOR UPDATE`,
      [bookingId]
    );

    const booking = rows[0];
    if (!booking) {
      throw new AppError(404, 'Booking not found.');
    }
    if (booking.user_id !== user.id) {
      throw new AppError(403, 'You can only cancel your own bookings.');
    }
    if (booking.status === 'cancelled') {
      throw new AppError(409, 'Booking has already been cancelled.');
    }

    await client.query(
      `SELECT id FROM event_seats
       WHERE booking_id = $1 AND status = 'booked'
       ORDER BY seat_number ASC
       FOR UPDATE`,
      [bookingId]
    );

    await client.query(
      `UPDATE event_seats
       SET status = 'available', booking_id = NULL
       WHERE booking_id = $1 AND status = 'booked'`,
      [bookingId]
    );

    await client.query(
      `UPDATE bookings
       SET status = 'cancelled', updated_at = NOW()
       WHERE id = $1`,
      [bookingId]
    );

    return bookingModel.findByIdWithDetails(bookingId, client);
  });
}

module.exports = {
  confirmHold,
  getMyBookings,
  getBookingById,
  cancelBooking,
};
