const db = require('../config/db');
const eventModel = require('../models/eventModel');
const seatModel = require('../models/seatModel');
const holdModel = require('../models/holdModel');
const { AppError } = require('../middleware/errorHandler');

function parseCapacity(value) {
  const cap = Number(value);
  if (!Number.isInteger(cap) || cap < 1 || cap > 5000) {
    throw new AppError(400, 'Capacity must be an integer between 1 and 5000.');
  }
  return cap;
}

function parseEventDate(value) {
  if (!value) {
    throw new AppError(400, 'Event date and time are required.');
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new AppError(400, 'Invalid event date format.');
  }
  return date.toISOString();
}

async function createEvent(user, payload) {
  if (!user || user.role !== 'organiser') {
    throw new AppError(403, 'Only organisers can create events.');
  }

  const { name, description, event_date, eventDate, venue, capacity, category, image_url, imageUrl } =
    payload || {};

  if (!name || typeof name !== 'string' || !name.trim()) {
    throw new AppError(400, 'Event name is required.');
  }
  if (!venue || typeof venue !== 'string' || !venue.trim()) {
    throw new AppError(400, 'Venue is required.');
  }

  const parsedDate = parseEventDate(event_date || eventDate);
  const parsedCapacity = parseCapacity(capacity);

  return db.withTransaction(async (client) => {
    const created = await eventModel.create(client, {
      name,
      description,
      eventDate: parsedDate,
      venue,
      capacity: parsedCapacity,
      category,
      imageUrl: image_url || imageUrl,
      organiserId: user.id,
    });

    await seatModel.createSeatsRange(client, created.id, 1, parsedCapacity);

    const fullEvent = await eventModel.findById(created.id, client);
    const seats = await seatModel.findByEventId(client, created.id, user.id);
    return { ...fullEvent, seats };
  });
}

async function listEvents(filters = {}) {
  await holdModel.expireOverdueHolds();
  return eventModel.findAll(filters);
}

async function getEventDetails(eventId, currentUserId = null) {
  await holdModel.expireOverdueHolds(null, eventId);
  const event = await eventModel.findById(eventId);
  if (!event) {
    throw new AppError(404, 'Event not found.');
  }
  const seats = await seatModel.findByEventId(db, eventId, currentUserId);
  return { ...event, seats };
}

async function updateEvent(user, eventId, payload) {
  if (!user || user.role !== 'organiser') {
    throw new AppError(403, 'Only organisers can update events.');
  }

  return db.withTransaction(async (client) => {
    const existing = await eventModel.lockById(client, eventId);
    if (!existing) {
      throw new AppError(404, 'Event not found.');
    }
    if (existing.organiser_id !== user.id) {
      throw new AppError(403, 'You can only manage your own events.');
    }

    await holdModel.expireOverdueHolds(client, eventId);

    const nextName =
      payload.name !== undefined ? String(payload.name).trim() : existing.name;
    if (!nextName) {
      throw new AppError(400, 'Event name cannot be empty.');
    }

    const nextVenue =
      payload.venue !== undefined ? String(payload.venue).trim() : existing.venue;
    if (!nextVenue) {
      throw new AppError(400, 'Venue cannot be empty.');
    }

    const nextDescription =
      payload.description !== undefined
        ? String(payload.description).trim()
        : existing.description;

    const rawDate = payload.event_date !== undefined ? payload.event_date : payload.eventDate;
    const nextDate = rawDate !== undefined ? parseEventDate(rawDate) : existing.event_date;

    const nextCategory =
      payload.category !== undefined ? String(payload.category).trim() || 'General' : existing.category;

    const rawImage = payload.image_url !== undefined ? payload.image_url : payload.imageUrl;
    const nextImageUrl = rawImage !== undefined ? rawImage || null : existing.image_url;

    const nextStatus =
      payload.status !== undefined ? String(payload.status).trim().toLowerCase() : existing.status;
    if (!['active', 'cancelled'].includes(nextStatus)) {
      throw new AppError(400, "Event status must be 'active' or 'cancelled'.");
    }

    let nextCapacity = existing.capacity;
    if (payload.capacity !== undefined) {
      nextCapacity = parseCapacity(payload.capacity);
      if (nextCapacity > existing.capacity) {
        await seatModel.createSeatsRange(
          client,
          eventId,
          existing.capacity + 1,
          nextCapacity
        );
      } else if (nextCapacity < existing.capacity) {
        const { rows: blockingSeats } = await client.query(
          `SELECT seat_label
           FROM event_seats
           WHERE event_id = $1 AND seat_number > $2 AND status <> 'available'
           ORDER BY seat_number ASC`,
          [eventId, nextCapacity]
        );
        if (blockingSeats.length > 0) {
          const labels = blockingSeats.slice(0, 8).map((s) => s.seat_label).join(', ');
          throw new AppError(
            409,
            `Cannot reduce capacity to ${nextCapacity} because seats beyond that range are held or booked (${labels}).`
          );
        }
        await client.query(
          `DELETE FROM event_seats
           WHERE event_id = $1 AND seat_number > $2 AND status = 'available'`,
          [eventId, nextCapacity]
        );
      }
    }

    await client.query(
      `UPDATE events
       SET name = $1,
           description = $2,
           event_date = $3,
           venue = $4,
           capacity = $5,
           category = $6,
           image_url = $7,
           status = $8,
           updated_at = NOW()
       WHERE id = $9`,
      [
        nextName,
        nextDescription,
        nextDate,
        nextVenue,
        nextCapacity,
        nextCategory,
        nextImageUrl,
        nextStatus,
        eventId,
      ]
    );

    const updated = await eventModel.findById(eventId, client);
    const seats = await seatModel.findByEventId(client, eventId, user.id);
    return { ...updated, seats };
  });
}

async function deleteOrCancelEvent(user, eventId, mode = 'delete') {
  if (!user || user.role !== 'organiser') {
    throw new AppError(403, 'Only organisers can delete or cancel events.');
  }

  return db.withTransaction(async (client) => {
    const existing = await eventModel.lockById(client, eventId);
    if (!existing) {
      throw new AppError(404, 'Event not found.');
    }
    if (existing.organiser_id !== user.id) {
      throw new AppError(403, 'You can only manage your own events.');
    }

    if (mode === 'cancel') {
      await client.query(
        `UPDATE events SET status = 'cancelled', updated_at = NOW() WHERE id = $1`,
        [eventId]
      );
      await client.query(
        `UPDATE holds SET status = 'cancelled', updated_at = NOW()
         WHERE event_id = $1 AND status = 'active'`,
        [eventId]
      );
      await client.query(
        `UPDATE bookings SET status = 'cancelled', updated_at = NOW()
         WHERE event_id = $1 AND status = 'confirmed'`,
        [eventId]
      );
      await client.query(
        `UPDATE event_seats
         SET status = 'available', hold_id = NULL, booking_id = NULL
         WHERE event_id = $1`,
        [eventId]
      );
      const updated = await eventModel.findById(eventId, client);
      return { action: 'cancelled', event: updated };
    }

    // Delete bookings first because bookings.hold_id has ON DELETE RESTRICT
    await client.query(`DELETE FROM bookings WHERE event_id = $1`, [eventId]);
    await client.query(`DELETE FROM events WHERE id = $1`, [eventId]);
    return { action: 'deleted', id: eventId };
  });
}

module.exports = {
  createEvent,
  listEvents,
  getEventDetails,
  updateEvent,
  deleteOrCancelEvent,
};
