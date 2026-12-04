# EventHub -- Event Booking Platform

**Tagline:** Discover Events. Reserve Your Seat.

EventHub is a full-stack event booking platform where users can discover
events, check seat availability, temporarily hold seats, confirm
bookings, and manage reservations. Organisers can create and manage
events with a fixed capacity.

## Features

-   User registration and login with secure password hashing
-   JWT authentication and User/Organiser roles
-   Organiser event creation and management
-   Browse, search, and view event availability
-   Temporary seat holds with a 2-minute expiry
-   Booking confirmation with idempotency keys
-   Hold and booking cancellation
-   Automatic release of expired or cancelled seats
-   Personal dashboard for holds and bookings

## Technology Stack

-   Frontend: React.js, HTML, CSS, JavaScript
-   Backend: Node.js and Express.js
-   Database: PostgreSQL
-   Authentication: JSON Web Tokens (JWT)
-   API testing: Postman
-   Version control: Git and GitHub

> Update this section if your actual implementation uses different
> technologies.

## Booking Guarantees

1.  **No overselling:** Active holds plus confirmed bookings must never
    exceed event capacity. Enforce this with database transactions and
    concurrency control.
2.  **Automatic expiry:** Unconfirmed holds stop counting against
    availability after their expiry time.
3.  **Idempotent confirmation:** Retrying a confirmation with the same
    idempotency key returns the original booking.
4.  **Ownership security:** Users can confirm or cancel only their own
    holds and bookings. Enforce this on the server.
5.  **Inventory reconciliation:**
    `Available seats = Capacity - Active holds - Confirmed bookings`.

Cancelled and expired reservations must not count against availability.

## Suggested Project Structure

``` text
EventHub/
├── frontend/
│   └── src/
│       ├── components/
│       ├── pages/
│       ├── services/
│       └── styles/
├── backend/
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── jobs/
│   │   ├── tests/
│   │   ├── app.js
│   │   └── server.js
│   ├── migrations/
│   └── package.json
├── .gitignore
└── README.md
```

Adjust this tree to match your actual repository.

## Suggested Database Tables

-   **users:** name, email, password hash, role, created timestamp
-   **events:** name, description, date, venue, capacity, organiser ID
-   **holds:** user ID, event ID, seat count, status, expiry timestamp
-   **bookings:** user ID, event ID, hold ID, seat count, status,
    idempotency key

Use primary keys, foreign keys, unique constraints, indexes, and
suitable check constraints.

## Suggested REST API

  Method   Endpoint                   Purpose
  -------- -------------------------- --------------------------------
  POST     `/api/auth/register`       Register
  POST     `/api/auth/login`          Log in
  POST     `/api/events`              Create event
  GET      `/api/events`              List events
  GET      `/api/events/:id`          Event details and availability
  PUT      `/api/events/:id`          Update event
  DELETE   `/api/events/:id`          Cancel/delete event
  POST     `/api/events/:id/holds`    Create temporary hold
  GET      `/api/holds/:id`           Get hold details
  DELETE   `/api/holds/:id`           Cancel hold
  POST     `/api/holds/:id/confirm`   Confirm booking
  GET      `/api/bookings/my`         List own bookings
  GET      `/api/bookings/:id`        Get booking details
  DELETE   `/api/bookings/:id`        Cancel booking

Protect private endpoints with authentication and server-side ownership
checks. Document the routes actually implemented.

## Getting Started

### Prerequisites

-   Node.js (LTS recommended)
-   npm
-   PostgreSQL
-   Git

### 1. Clone the repository

``` bash
git clone YOUR_GITHUB_REPOSITORY_URL
cd EventHub
```

Replace the placeholder with your GitHub repository URL.

### 2. Install dependencies

If frontend and backend have separate `package.json` files, run
`npm install` in each folder:

``` bash
npm install
```

### 3. Configure environment variables

Create a backend `.env` file based on `.env.example`. Example values
(use the variable names expected by your code):

``` env
PORT=5000
DATABASE_URL=postgresql://USERNAME:PASSWORD@localhost:5432/eventhub
JWT_SECRET=replace_with_a_long_random_secret
```

Never commit `.env` files or real credentials to GitHub.

### 4. Create and migrate the database

Create a PostgreSQL database named `eventhub`. Run the migration or
setup command defined by your project. For example, if configured:

``` bash
npm run migrate
```

### 5. Start the application

Run backend and frontend in separate terminals using the scripts in
their respective `package.json` files. For example:

``` bash
npm run dev
```

Check terminal output for the local URLs. Exact commands and ports
depend on your configuration.

## Testing

Run the test script configured in the backend `package.json`, for
example:

``` bash
npm test
```

Important tests: - Registration and login - Event creation and
browsing - Successful hold creation - Rejection when seats are
unavailable - Concurrent requests for the final available seat - Hold
expiry and seat release - Booking confirmation and idempotent retries -
Ownership checks - Cancellation and inventory reconciliation

**Critical concurrency test:** Create an event with one available seat
and send multiple hold requests simultaneously. Exactly one request
should reserve that seat.

## GitHub Workflow

``` bash
git add .
git commit -m "Describe your changes"
git push
```

Example `.gitignore` entries:

``` gitignore
node_modules/
.env
.env.*
!.env.example
dist/
build/
coverage/
```

Ignore generated folders only when they are not required as source
files.

## Security Notes

-   Hash passwords; never store plain-text passwords.
-   Keep JWT secrets and database credentials out of source control.
-   Validate incoming data.
-   Enforce roles and ownership on the backend.
-   Use database transactions for inventory-changing operations.
-   Avoid exposing secrets or stack traces in API error responses.

## Project Checklist

Update this checklist based on what is actually implemented and
tested. - \[ \] Authentication - \[ \] Organiser event management - \[
\] Event browsing and availability - \[ \] Temporary seat holds - \[ \]
Automatic hold expiration - \[ \] Idempotent booking confirmation - \[
\] Hold and booking cancellation - \[ \] My Bookings dashboard - \[ \]
Concurrent booking tests - \[ \] Inventory reconciliation tests

## Future Improvements

-   Email booking confirmations
-   Event categories and advanced search
-   Organiser analytics
-   Waitlists for fully booked events
-   Payment integration, if required

## Author

**Project:** EventHub -- Event Booking Platform
