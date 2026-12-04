const db = require('../config/db');

async function findByUserAndIdempotencyKey(client, userId, idempotencyKey) {
  const { rows } = await client.query(
    `SELECT * FROM bookings WHERE user_id = $1 AND idempotency_key = $2`,
    [userId, idempotencyKey]
  );
  return rows[0] || null;
}

async function create(client, { userId, eventId, holdId, seatCount, idempotencyKey }) {
  const { rows } = await client.query(
    `INSERT INTO bookings (user_id, event_id, hold_id, seat_count, status, idempotency_key)
     VALUES ($1, $2, $3, $4, 'confirmed', $5)
     RETURNING *`,
    [userId, eventId, holdId, seatCount, idempotencyKey]
  );
  return rows[0];
}

async function attachSeats(client, bookingId, seatIds) {
  if (!seatIds || seatIds.length === 0) return;
  await client.query(
    `INSERT INTO booking_seats (booking_id, seat_id)
     SELECT $1, UNNEST($2::uuid[])`,
    [bookingId, seatIds]
  );

  await client.query(
    `UPDATE event_seats
     SET status = 'booked', booking_id = $1, hold_id = NULL
     WHERE id = ANY($2::uuid[])`,
    [bookingId, seatIds]
  );
}

async function findByIdWithDetails(bookingId, client = db) {
  const { rows } = await client.query(
    `SELECT
       b.*,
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
           FROM booking_seats bs
           JOIN event_seats es ON es.id = bs.seat_id
           WHERE bs.booking_id = b.id
         ),
         '[]'::json
       ) AS seats
     FROM bookings b
     JOIN events e ON e.id = b.event_id
     WHERE b.id = $1`,
    [bookingId]
  );
  return rows[0] || null;
}

async function findByUser(userId) {
  const { rows } = await db.query(
    `SELECT
       b.*,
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
           FROM booking_seats bs
           JOIN event_seats es ON es.id = bs.seat_id
           WHERE bs.booking_id = b.id
         ),
         '[]'::json
       ) AS seats
     FROM bookings b
     JOIN events e ON e.id = b.event_id
     WHERE b.user_id = $1
     ORDER BY b.created_at DESC`,
    [userId]
  );
  return rows;
}

module.exports = {
  findByUserAndIdempotencyKey,
  create,
  attachSeats,
  findByIdWithDetails,
  findByUser,
};
