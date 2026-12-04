# EventHub

**Discover Events. Reserve Your Seat.**

EventHub is a full-stack event booking platform built with React, Node.js, Express, and PostgreSQL. It supports interactive exact seat-level reservations, 2-minute temporary holds, idempotent booking confirmations, and strict database-level concurrency control to guarantee zero overselling.

---

## Mandatory Booking Guarantees

- **G1 – No Overselling**: Every hold and confirmation executes inside a PostgreSQL transaction (`BEGIN ... COMMIT`) locking the target `events` row and exact `event_seats` rows (`SELECT ... FOR UPDATE` ordered deterministically by `seat_number ASC`). Concurrent requests for the last seat are serialized by PostgreSQL so only one wins and the rest receive `409 Conflict`.
- **G2 – Automatic Hold Expiration**: Each hold expires after **2 minutes** (`120` seconds). A background expiry worker (`src/jobs/holdExpiryWorker.js`) periodically releases expired holds, and lazy expiration-on-read runs inside event/hold/booking queries and transactions.
- **G3 – Idempotent Confirmation**: `POST /api/holds/:id/confirm` requires an `Idempotency-Key` header (or `idempotency_key` body field) backed by a `UNIQUE (user_id, idempotency_key)` constraint. Repeated or simultaneous retries with the same key return the original booking without creating duplicates.
- **G4 – Ownership Security**: Backend middleware and service queries verify JWT authentication, `organiser` vs `user` roles, and resource `user_id` / `organiser_id` ownership on every mutation and private read.
- **G5 – Inventory Reconciliation**: Exact seat-level tracking (`event_seats` with DB `CHECK` constraint `chk_event_seat_ownership`) guarantees:
  `Available Seats = Total Capacity - Active Holds - Confirmed Bookings`

---

## Project Structure

```text
EventHub/
├── backend/
│   ├── migrations/
│   │   └── 001_initial_schema.sql
│   ├── src/
│   │   ├── config/          # env, pg pool & transaction helper, migrate, seed
│   │   ├── controllers/     # auth, event, hold, booking controllers
│   │   ├── jobs/            # background 2-minute hold expiry worker
│   │   ├── middleware/      # JWT auth, role guard, UUID validation, error handler
│   │   ├── models/          # SQL queries for users, events, event_seats, holds, bookings
│   │   ├── routes/          # Express route definitions
│   │   ├── services/        # Transactional business logic & row-level locking
│   │   ├── tests/           # Integration & concurrency test suite (node:test + supertest)
│   │   ├── app.js
│   │   └── server.js
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/      # Navbar, Footer, EventCard, SeatMap, CountdownTimer, Toasts
│   │   ├── context/         # AuthContext, ToastContext
│   │   ├── pages/           # All 10 pages (Home, Auth, Events, Details, Seats, Confirm, Dashboards)
│   │   ├── services/        # Fetch API client & idempotency key helper
│   │   ├── styles/          # Responsive CSS design system
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
├── postman/
│   └── EventHub.postman_collection.json
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

---

## Database Schema

- `users`: `id`, `name`, `email` (unique), `password_hash`, `role` (`user` | `organiser`), `created_at`
- `events`: `id`, `name`, `description`, `event_date`, `venue`, `capacity`, `category`, `image_url`, `status`, `organiser_id`, `created_at`, `updated_at`
- `holds`: `id`, `user_id`, `event_id`, `seat_count`, `status` (`active` | `confirmed` | `cancelled` | `expired`), `expires_at`, `created_at`, `updated_at`
- `bookings`: `id`, `user_id`, `event_id`, `hold_id` (unique), `seat_count`, `status` (`confirmed` | `cancelled`), `idempotency_key` (unique per user), `created_at`, `updated_at`
- `event_seats`: Exact seat rows (`A1`, `A2`, ...) per event with `status` (`available` | `held` | `booked`), `hold_id`, `booking_id`, and check constraints
- `hold_seats` & `booking_seats`: Immutable seat audit mapping for every hold and booking

---

## Getting Started

### Prerequisites

- **Node.js** 18+ (tested on Node v24.16.0)
- **PostgreSQL** 14+ (or set `USE_EMBEDDED_PG=true` in `backend/.env` to use the bundled local PostgreSQL instance)

### 1. Install Dependencies

```bash
npm run install:all
```

### 2. Configure Environment Variables

Copy `.env.example` to `backend/.env`:

```bash
cp backend/.env.example backend/.env
```

Edit `backend/.env` with your PostgreSQL connection string (`DATABASE_URL`) and a strong `JWT_SECRET`.  
If you do not have a system PostgreSQL server running locally, you can set `USE_EMBEDDED_PG=true` in `backend/.env` to start an embedded PostgreSQL instance automatically on port `5433`.

### 3. Run Database Migrations & Optional Seed Data

```bash
npm run migrate
npm run seed
```

Seeded demo accounts (if you run `npm run seed`):
- **Organiser**: `organiser@eventhub.io` / `Organiser123!`
- **Attendee**: `alex@eventhub.io` / `User123!`

### 4. Start Backend & Frontend

In terminal 1:
```bash
npm run dev:backend
```

In terminal 2:
```bash
npm run dev:frontend
```

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000/api`

---

## Running Automated Tests

The test suite runs against a real PostgreSQL instance and verifies all 5 booking guarantees (`G1`–`G5`), including simultaneous concurrent requests competing for the last available seat:

```bash
npm test
```

*(Optionally set `TEST_DATABASE_URL` to target an external test database; otherwise it spins up an isolated `embedded-postgres` test cluster automatically.)*

---

## API Documentation

Import [`postman/EventHub.postman_collection.json`](postman/EventHub.postman_collection.json) into Postman or call the endpoints directly:

### Authentication
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public | Register as `user` or `organiser` |
| `POST` | `/api/auth/login` | Public | Login and receive JWT token |
| `GET` | `/api/auth/me` | Bearer | Get current authenticated user |

### Events
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/events` | Optional | List events (`?search=...&date=YYYY-MM-DD&category=...&mine=true`) |
| `GET` | `/api/events/:id` | Optional | Event details, live inventory, and exact `seats` map |
| `POST` | `/api/events` | Organiser | Create event and generate exact seat map |
| `PUT` | `/api/events/:id` | Organiser (Owner) | Update event details or safely resize capacity |
| `DELETE` | `/api/events/:id` | Organiser (Owner) | Delete event (`?mode=cancel` to cancel instead) |

### Holds (2-Minute Temporary Reservations)
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/events/:id/holds` | Bearer | Hold exact seats (`{ seatIds }`, `{ seatLabels }`, `{ seatNumbers }`) or `{ seatCount }` |
| `GET` | `/api/holds/:id` | Owner | Get hold details, exact seats, and `remaining_seconds` |
| `DELETE` | `/api/holds/:id` | Owner | Cancel active hold and release exact seats |

### Bookings
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/holds/:id/confirm` | Owner | Confirm hold with `Idempotency-Key` header or `idempotency_key` body |
| `GET` | `/api/bookings/my` | Bearer | Get user's active holds, confirmed, cancelled, and expired records |
| `GET` | `/api/bookings/:id` | Owner | Get booking details and exact seats |
| `DELETE` | `/api/bookings/:id` | Owner | Cancel confirmed booking and release exact seats |
