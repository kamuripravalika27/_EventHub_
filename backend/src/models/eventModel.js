const db = require('../config/db');

const EVENT_WITH_INVENTORY_SELECT = `
  SELECT
    e.id,
    e.name,
    e.description,
    e.event_date,
    e.venue,
    e.capacity,
    e.category,
    e.image_url,
    e.status,
    e.organiser_id,
    e.created_at,
    e.updated_at,
    u.name AS organiser_name,
    u.email AS organiser_email,
    COALESCE(h_agg.active_holds, 0)::int AS active_holds,
    COALESCE(b_agg.confirmed_bookings, 0)::int AS confirmed_bookings,
    (e.capacity - COALESCE(h_agg.active_holds, 0) - COALESCE(b_agg.confirmed_bookings, 0))::int AS available_seats
  FROM events e
  JOIN users u ON u.id = e.organiser_id
  LEFT JOIN (
    SELECT event_id, SUM(seat_count) AS active_holds
    FROM holds
    WHERE status = 'active' AND expires_at > NOW()
    GROUP BY event_id
  ) h_agg ON h_agg.event_id = e.id
  LEFT JOIN (
    SELECT event_id, SUM(seat_count) AS confirmed_bookings
    FROM bookings
    WHERE status = 'confirmed'
    GROUP BY event_id
  ) b_agg ON b_agg.event_id = e.id
`;

async function create(client, { name, description, eventDate, venue, capacity, category, imageUrl, organiserId }) {
  const { rows } = await client.query(
    `INSERT INTO events (name, description, event_date, venue, capacity, category, image_url, organiser_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING *`,
    [
      name.trim(),
      (description || '').trim(),
      eventDate,
      venue.trim(),
      capacity,
      (category || 'General').trim(),
      imageUrl || null,
      organiserId,
    ]
  );
  return rows[0];
}

async function findAll({ search, date, category, organiserId, includeCancelled = false } = {}) {
  const conditions = [];
  const params = [];

  if (!includeCancelled) {
    conditions.push(`e.status = 'active'`);
  }

  if (search && search.trim()) {
    params.push(`%${search.trim()}%`);
    const idx = params.length;
    conditions.push(`(e.name ILIKE $${idx} OR e.venue ILIKE $${idx} OR e.description ILIKE $${idx})`);
  }

  if (date && date.trim()) {
    params.push(date.trim());
    conditions.push(`DATE(e.event_date AT TIME ZONE 'UTC') = $${params.length}::date`);
  }

  if (category && category.trim() && category !== 'All') {
    params.push(category.trim());
    conditions.push(`LOWER(e.category) = LOWER($${params.length})`);
  }

  if (organiserId) {
    params.push(organiserId);
    conditions.push(`e.organiser_id = $${params.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const sql = `
    ${EVENT_WITH_INVENTORY_SELECT}
    ${whereClause}
    ORDER BY e.event_date ASC, e.created_at DESC
  `;

  const { rows } = await db.query(sql, params);
  return rows;
}

async function findById(id, client = db) {
  const { rows } = await client.query(
    `${EVENT_WITH_INVENTORY_SELECT}
     WHERE e.id = $1`,
    [id]
  );
  return rows[0] || null;
}

async function lockById(client, id) {
  const { rows } = await client.query(
    `SELECT * FROM events WHERE id = $1 FOR UPDATE`,
    [id]
  );
  return rows[0] || null;
}

module.exports = {
  create,
  findAll,
  findById,
  lockById,
};
