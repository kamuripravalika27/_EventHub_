const db = require('../config/db');

/**
 * Atomically expires overdue active holds and releases their event_seats back to 'available'.
 * If eventId is provided, scopes to that event (without SKIP LOCKED so inventory is strictly up to date).
 * If eventId is null (background worker), uses SKIP LOCKED to avoid blocking active transactions.
 */
async function expireOverdueHolds(client = null, eventId = null) {
  const run = async (c) => {
    const lockMode = eventId ? 'FOR UPDATE' : 'FOR UPDATE SKIP LOCKED';
    const { rows: expiredRows } = await c.query(
      `WITH target_holds AS (
         SELECT id
         FROM holds
         WHERE status = 'active'
           AND expires_at <= NOW()
           AND ($1::uuid IS NULL OR event_id = $1::uuid)
         ORDER BY id ASC
         ${lockMode}
       ),
       updated_holds AS (
         UPDATE holds h
         SET status = 'expired', updated_at = NOW()
         FROM target_holds th
         WHERE h.id = th.id
         RETURNING h.id, h.event_id
       ),
       released_seats AS (
         UPDATE event_seats es
         SET status = 'available', hold_id = NULL
         FROM updated_holds uh
         WHERE es.hold_id = uh.id AND es.status = 'held'
         RETURNING es.id
       )
       SELECT uh.id FROM updated_holds uh`,
      [eventId]
    );
    return expiredRows.map((r) => r.id);
  };

  if (client) {
    return run(client);
  }
  return db.withTransaction(run);
}

async function create(client, { userId, eventId, seatCount, durationSeconds }) {
  const { rows } = await client.query(
    `INSERT INTO holds (user_id, event_id, seat_count, status, expires_at)
     VALUES ($1, $2, $3, 'active', NOW() + ($4 || ' seconds')::interval)
     RETURNING *, EXTRACT(EPOCH FROM (expires_at - NOW())) AS remaining_seconds`,
    [userId, eventId, seatCount, String(durationSeconds)]
  );
  return rows[0];
}

async function attachSeats(client, holdId, seatIds) {
  if (!seatIds || seatIds.length === 0) return;
  await client.query(
    `INSERT INTO hold_seats (hold_id, seat_id)
     SELECT $1, UNNEST($2::uuid[])`,
    [holdId, seatIds]
  );

  await client.query(
    `UPDATE event_seats
     SET status = 'held', hold_id = $1, booking_id = NULL
     WHERE id = ANY($2::uuid[])`,
    [holdId, seatIds]
  );
}

async function findByIdWithDetails(holdId, client = db) {
  const { rows } = await client.query(
    `SELECT
       h.*,
       GREATEST(0, EXTRACT(EPOCH FROM (h.expires_at - NOW())))::int AS remaining_seconds,
       (h.status = 'active' AND h.expires_at <= NOW()) AS is_overdue,
       e.name AS event_name,
       e.description AS event_description,
       e.event_date,
       e.venue,
       e.capacity AS event_capacity,
       e.category AS event_category,
       e.status AS event_status,
       COALESCE(
         (
           SELECT json_agg(
             json_build_object(
               'id', es.id,
               'seat_number', es.seat_number,
               'row_label', es.row_label,
               'col_number', es.col_number,
               'seat_label', es.seat_label
             ) ORDER BY es.seat_number ASC
           )
           FROM hold_seats hs
           JOIN event_seats es ON es.id = hs.seat_id
           WHERE hs.hold_id = h.id
         ),
         '[]'::json
       ) AS seats
     FROM holds h
     JOIN events e ON e.id = h.event_id
     WHERE h.id = $1`,
    [holdId]
  );
  return rows[0] || null;
}

async function findByUser(userId) {
  const { rows } = await db.query(
    `SELECT
       h.*,
       GREATEST(0, EXTRACT(EPOCH FROM (h.expires_at - NOW())))::int AS remaining_seconds,
       e.name AS event_name,
       e.event_date,
       e.venue,
       e.category AS event_category,
       e.status AS event_status,
       COALESCE(
         (
           SELECT json_agg(
             json_build_object(
               'id', es.id,
               'seat_number', es.seat_number,
               'row_label', es.row_label,
               'col_number', es.col_number,
               'seat_label', es.seat_label
             ) ORDER BY es.seat_number ASC
           )
           FROM hold_seats hs
           JOIN event_seats es ON es.id = hs.seat_id
           WHERE hs.hold_id = h.id
         ),
         '[]'::json
       ) AS seats
     FROM holds h
     JOIN events e ON e.id = h.event_id
     WHERE h.user_id = $1
     ORDER BY h.created_at DESC`,
    [userId]
  );
  return rows;
}

module.exports = {
  expireOverdueHolds,
  create,
  attachSeats,
  findByIdWithDetails,
  findByUser,
};
