const bcrypt = require('bcryptjs');
const db = require('./db');
const { runMigrations } = require('./migrate');
const seatModel = require('../models/seatModel');

async function seed() {
  await runMigrations();

  await db.withTransaction(async (client) => {
    // Check if seed data already exists
    const { rows: existingUsers } = await client.query(
      `SELECT id FROM users WHERE email IN ('organiser@eventhub.io', 'alex@eventhub.io')`
    );

    let organiserId;
    if (existingUsers.length === 0) {
      const orgHash = await bcrypt.hash('Organiser123!', 10);
      const userHash = await bcrypt.hash('User123!', 10);

      const { rows: orgRows } = await client.query(
        `INSERT INTO users (name, email, password_hash, role)
         VALUES ('Maya Lin (Horizon Live)', 'organiser@eventhub.io', $1, 'organiser')
         RETURNING id`,
        [orgHash]
      );
      organiserId = orgRows[0].id;

      await client.query(
        `INSERT INTO users (name, email, password_hash, role)
         VALUES ('Alex Rivera', 'alex@eventhub.io', $1, 'user')`,
        [userHash]
      );
    } else {
      const { rows: orgRows } = await client.query(
        `SELECT id FROM users WHERE email = 'organiser@eventhub.io'`
      );
      organiserId = orgRows[0]?.id;
    }

    if (!organiserId) return;

    const { rows: existingEvents } = await client.query(
      `SELECT COUNT(*)::int AS cnt FROM events`
    );
    if (existingEvents[0].cnt > 0) {
      console.log('[Seed] Events already present, skipping event seeding.');
      return;
    }

    const now = Date.now();
    const day = 24 * 60 * 60 * 1000;
    const sampleEvents = [
      {
        name: 'Aurora Synth & Symphony Night',
        description:
          'An immersive audiovisual concert blending analog synthesizers with a 24-piece chamber orchestra in custom spatial audio.',
        eventDate: new Date(now + 7 * day).toISOString(),
        venue: 'Grand Symphony Hall, San Francisco',
        capacity: 50,
        category: 'Music',
        imageUrl:
          'https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&w=1200&q=80',
      },
      {
        name: 'Distributed Systems & Scale Summit 2027',
        description:
          'Deep-dive engineering talks on consensus, PostgreSQL internals, zero-oversell architectures, and real-time event streaming.',
        eventDate: new Date(now + 14 * day).toISOString(),
        venue: 'Moscone West Auditorium, San Francisco',
        capacity: 60,
        category: 'Tech',
        imageUrl:
          'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1200&q=80',
      },
      {
        name: 'Midnight Comedy & Improv Showcase',
        description:
          'Intimate late-night stand-up and unscripted comedy featuring touring headliners in a 40-seat cabaret room.',
        eventDate: new Date(now + 5 * day).toISOString(),
        venue: 'Velvet Room Theater, New York',
        capacity: 40,
        category: 'Comedy',
        imageUrl:
          'https://images.unsplash.com/photo-1585699324551-f6c309eedeca?auto=format&fit=crop&w=1200&q=80',
      },
      {
        name: 'Design Craft & Interactive Futures',
        description:
          'Hands-on workshops and fireside conversations covering design systems, spatial interfaces, and accessible typography.',
        eventDate: new Date(now + 21 * day).toISOString(),
        venue: 'Pier 27 Pavilion, Seattle',
        capacity: 30,
        category: 'Design',
        imageUrl:
          'https://images.unsplash.com/photo-1505373877841-8d25f7d46678?auto=format&fit=crop&w=1200&q=80',
      },
    ];

    for (const ev of sampleEvents) {
      const { rows } = await client.query(
        `INSERT INTO events (name, description, event_date, venue, capacity, category, image_url, organiser_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id`,
        [
          ev.name,
          ev.description,
          ev.eventDate,
          ev.venue,
          ev.capacity,
          ev.category,
          ev.imageUrl,
          organiserId,
        ]
      );
      await seatModel.createSeatsRange(client, rows[0].id, 1, ev.capacity);
    }

    console.log('[Seed] Created demo organiser, user, and 4 events with exact seat maps.');
  });
}

if (require.main === module) {
  const { bootstrapDatabase, teardownDatabase } = require('./bootstrap');
  bootstrapDatabase()
    .then(() => seed())
    .then(async () => {
      await teardownDatabase();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('Seed failed:', err);
      await teardownDatabase();
      process.exit(1);
    });
}

module.exports = { seed };
