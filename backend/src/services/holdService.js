const db = require('../config/db');
const env = require('../config/env');
const eventModel = require('../models/eventModel');
const holdModel = require('../models/holdModel');
const { AppError } = require('../middleware/errorHandler');
const { isValidUUID } = require('../middleware/validate');

function normalizeSeatSelection(payload = {}) {
  const {
    seatIds,
    seat_ids,
    seatLabels,
    seat_labels,
    seatNumbers,
    seat_numbers,
    seatCount,
    seat_count,
  } = payload;

  const rawIds = seatIds || seat_ids;
  const rawLabels = seatLabels || seat_labels;
  const rawNumbers = seatNumbers || seat_numbers;
  const rawCount = seatCount !== undefined ? seatCount : seat_count;

  const modesProvided = [rawIds, rawLabels, rawNumbers].filter((v) => v !== undefined);
  if (modesProvided.length > 1) {
    throw new AppError(
      400,
      'Provide only one of seatIds, seatLabels, or seatNumbers per hold request.'
    );
  }

  let selectionType = null;
  let values = [];

  if (rawIds !== undefined) {
    if (!Array.isArray(rawIds) || rawIds.length === 0) {
      throw new AppError(400, 'seatIds must be a non-empty array of seat UUIDs.');
    }
    const trimmed = rawIds.map((id) => String(id).trim());
    if (trimmed.some((id) => !isValidUUID(id))) {
      throw new AppError(400, 'Every item in seatIds must be a valid UUID.');
    }
    if (new Set(trimmed).size !== trimmed.length) {
      throw new AppError(400, 'Duplicate seat IDs are not allowed.');
    }
    selectionType = 'ids';
    values = trimmed;
  } else if (rawLabels !== undefined) {
    if (!Array.isArray(rawLabels) || rawLabels.length === 0) {
      throw new AppError(400, 'seatLabels must be a non-empty array (e.g. ["A1", "A2"]).');
    }
    const normalized = rawLabels.map((lbl) => String(lbl).trim().toUpperCase());
    if (normalized.some((lbl) => !lbl)) {
      throw new AppError(400, 'Seat labels cannot be empty.');
    }
    if (new Set(normalized).size !== normalized.length) {
      throw new AppError(400, 'Duplicate seat labels are not allowed.');
    }
    selectionType = 'labels';
    values = normalized;
  } else if (rawNumbers !== undefined) {
    if (!Array.isArray(rawNumbers) || rawNumbers.length === 0) {
      throw new AppError(400, 'seatNumbers must be a non-empty array of positive integers.');
    }
    const nums = rawNumbers.map((n) => Number(n));
    if (nums.some((n) => !Number.isInteger(n) || n < 1)) {
      throw new AppError(400, 'Every item in seatNumbers must be a positive integer.');
    }
    if (new Set(nums).size !== nums.length) {
      throw new AppError(400, 'Duplicate seat numbers are not allowed.');
    }
    selectionType = 'numbers';
    values = nums;
  }

  if (selectionType) {
    if (rawCount !== undefined) {
      const parsedCount = Number(rawCount);
      if (!Number.isInteger(parsedCount) || parsedCount !== values.length) {
        throw new AppError(
          400,
          'seatCount must match the number of selected seats.'
        );
      }
    }
    return { selectionType, values, count: values.length };
  }

  const parsedCount = Number(rawCount);
  if (!Number.isInteger(parsedCount) || parsedCount < 1) {
    throw new AppError(
      400,
      'Provide seatIds, seatLabels, seatNumbers, or a positive integer seatCount.'
    );
  }
  return { selectionType: 'count', values: [], count: parsedCount };
}

async function createHold(user, eventId, payload) {
  const selection = normalizeSeatSelection(payload);

  return db.withTransaction(async (client) => {
    // Lock order: events -> holds -> event_seats
    const event = await eventModel.lockById(client, eventId);
    if (!event) {
      throw new AppError(404, 'Event not found.');
    }
    if (event.status !== 'active') {
      throw new AppError(409, 'This event has been cancelled and is not accepting reservations.');
    }
    if (selection.count > event.capacity) {
      throw new AppError(
        409,
        `Requested ${selection.count} seats exceeds event capacity of ${event.capacity}.`
      );
    }

    // Lazily release any expired holds for this event inside the locked transaction
    await holdModel.expireOverdueHolds(client, eventId);

    let lockedSeats = [];

    if (selection.selectionType === 'ids') {
      const { rows } = await client.query(
        `SELECT * FROM event_seats
         WHERE event_id = $1 AND id = ANY($2::uuid[])
         ORDER BY seat_number ASC
         FOR UPDATE`,
        [eventId, selection.values]
      );
      if (rows.length !== selection.count) {
        throw new AppError(404, 'One or more requested seats do not exist for this event.');
      }
      lockedSeats = rows;
    } else if (selection.selectionType === 'labels') {
      const { rows } = await client.query(
        `SELECT * FROM event_seats
         WHERE event_id = $1 AND UPPER(seat_label) = ANY($2::text[])
         ORDER BY seat_number ASC
         FOR UPDATE`,
        [eventId, selection.values]
      );
      if (rows.length !== selection.count) {
        throw new AppError(404, 'One or more requested seat labels do not exist for this event.');
      }
      lockedSeats = rows;
    } else if (selection.selectionType === 'numbers') {
      const { rows } = await client.query(
        `SELECT * FROM event_seats
         WHERE event_id = $1 AND seat_number = ANY($2::int[])
         ORDER BY seat_number ASC
         FOR UPDATE`,
        [eventId, selection.values]
      );
      if (rows.length !== selection.count) {
        throw new AppError(404, 'One or more requested seat numbers do not exist for this event.');
      }
      lockedSeats = rows;
    } else {
      const { rows } = await client.query(
        `SELECT * FROM event_seats
         WHERE event_id = $1 AND status = 'available'
         ORDER BY seat_number ASC
         LIMIT $2
         FOR UPDATE`,
        [eventId, selection.count]
      );
      if (rows.length < selection.count) {
        throw new AppError(409, 'Insufficient seats available for this event.', {
          requested: selection.count,
          available: rows.length,
        });
      }
      lockedSeats = rows;
    }

    const unavailable = lockedSeats.filter((s) => s.status !== 'available');
    if (unavailable.length > 0) {
      throw new AppError(
        409,
        `Seat(s) ${unavailable.map((s) => s.seat_label).join(', ')} are no longer available.`,
        {
          unavailableSeats: unavailable.map((s) => ({
            id: s.id,
            seat_label: s.seat_label,
            status: s.status,
          })),
        }
      );
    }

    const hold = await holdModel.create(client, {
      userId: user.id,
      eventId,
      seatCount: lockedSeats.length,
      durationSeconds: env.holdDurationSeconds,
    });

    await holdModel.attachSeats(
      client,
      hold.id,
      lockedSeats.map((s) => s.id)
    );

    return holdModel.findByIdWithDetails(hold.id, client);
  });
}

async function getHold(user, holdId) {
  await holdModel.expireOverdueHolds();
  const hold = await holdModel.findByIdWithDetails(holdId);
  if (!hold) {
    throw new AppError(404, 'Hold not found.');
  }
  if (hold.user_id !== user.id) {
    throw new AppError(403, 'You are not authorised to view this hold.');
  }
  return hold;
}

async function cancelHold(user, holdId) {
  const outcome = await db.withTransaction(async (client) => {
    const { rows } = await client.query(
      `SELECT *, (status = 'active' AND expires_at <= NOW()) AS is_overdue
       FROM holds
       WHERE id = $1
       FOR UPDATE`,
      [holdId]
    );

    const hold = rows[0];
    if (!hold) {
      throw new AppError(404, 'Hold not found.');
    }
    if (hold.user_id !== user.id) {
      throw new AppError(403, 'You can only cancel your own holds.');
    }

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

    if (hold.status === 'cancelled') {
      throw new AppError(409, 'Hold has already been cancelled.');
    }
    if (hold.status === 'expired') {
      throw new AppError(409, 'Hold has already expired.');
    }
    if (hold.status === 'confirmed') {
      throw new AppError(409, 'Confirmed holds cannot be cancelled; cancel the booking instead.');
    }

    await client.query(
      `SELECT id FROM event_seats
       WHERE hold_id = $1 AND status = 'held'
       ORDER BY seat_number ASC
       FOR UPDATE`,
      [holdId]
    );

    await client.query(
      `UPDATE event_seats
       SET status = 'available', hold_id = NULL
       WHERE hold_id = $1 AND status = 'held'`,
      [holdId]
    );

    await client.query(
      `UPDATE holds
       SET status = 'cancelled', updated_at = NOW()
       WHERE id = $1`,
      [holdId]
    );

    const updated = await holdModel.findByIdWithDetails(holdId, client);
    return { expiredNow: false, hold: updated };
  });

  if (outcome.expiredNow) {
    throw new AppError(409, 'Hold has already expired and its seats were released.');
  }

  return outcome.hold;
}

module.exports = {
  createHold,
  getHold,
  cancelHold,
};
