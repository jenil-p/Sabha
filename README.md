# Sabha — Event Ticket Booking System

Sabha is a full-stack Event Ticket Booking System built with strict TypeScript, Express 5, raw `pg` against PostgreSQL 17, and a Next.js App Router single-page frontend styled with Tailwind CSS.

Live demo: https://16-4-157-220.sslip.io

## Quick Start (Fresh Clone)

Run the entire stack (PostgreSQL 17, Express API, migrations, idempotent admin seed, and Next.js frontend) with one command:

```bash
docker compose up --build
```

Services started by Compose:
- **Frontend**: `http://localhost:3001`
- **Backend API**: `http://localhost:3000` (health check at `GET /health`)
- **PostgreSQL 17**: host port `5433` (`tickets_dev` for runtime, `tickets_test` initialized automatically for tests)

All Next.js `/api/*` requests are proxied to the backend at build time via `BACKEND_INTERNAL_URL` (default `http://backend:3000` in Docker, `http://localhost:3000` locally).

### Local-Only Admin Credentials

On startup, `backend` runs SQL migrations and seeds an initial admin account using the local-only Compose defaults (override via `.env` / environment variables):

- **Email**: `admin@example.com`
- **Password**: `local-dev-admin-password`

## Production Deployment

For production deployment with [docker-compose.prod.yml](docker-compose.prod.yml), [Caddyfile](Caddyfile), and [.env.production.example](.env.production.example) (automatic HTTPS via Caddy, internal-only `db`/`backend`/`frontend`, and required secrets without local defaults), see [docs/deployment.md](docs/deployment.md).

## Running Tests on a Fresh Clone

### Backend Tests & Coverage (`tickets_test`)

Backend tests run against a real PostgreSQL 17 `tickets_test` database and reset/migrate `tickets_test` automatically before running (`TEST_DATABASE_URL` defaults to `postgres://postgres:postgres@localhost:5433/tickets_test`):

```bash
docker compose up -d db
cd backend
npm ci
npm run test:coverage
```

### Frontend Tests, Typecheck & Production Build

```bash
cd frontend
npm ci
npm run typecheck
npm test
npm run build
```

## API Reference

All errors follow `{ "error": { "code", "message", "details" } }`. Authenticated endpoints require `Authorization: Bearer <token>`.

| Method | Endpoint | Auth | Request / Query | Response & Status Codes |
| --- | --- | --- | --- | --- |
| `GET` | `/health` | Public | None | `200 { status: "ok" }` |
| `POST` | `/api/auth/register` | Public | `{ name, email, password }` | `201 { user, token }`, `400`, `409` |
| `POST` | `/api/auth/login` | Public | `{ email, password }` | `200 { user, token }`, `400`, `401` |
| `GET` | `/api/events` | User / Admin | `?page=1&limit=50` (max `50`) | `200 { events, pagination }`, `400`, `401` |
| `GET` | `/api/events/search` | User / Admin | `?name&venue&category&from&to&minPrice&maxPrice&page&limit` | `200 { events, pagination }`, `400`, `401` |
| `POST` | `/api/events` | Admin | `{ eventCode, name, venue, category, startsAt, ticketPrice, seatsAvailable }` | `201 { event }`, `400`, `401`, `403`, `409` |
| `PUT` | `/api/events/:id` | Admin | `{ eventCode, name, venue, category, startsAt, ticketPrice }` (no `seatsAvailable`) | `200 { event }`, `400`, `401`, `403`, `404`, `409` |
| `POST` | `/api/events/:id/add-seats` | Admin | `{ seats }` (`1..100000`) | `200 { event }`, `400`, `401`, `403`, `404`, `409` |
| `DELETE` | `/api/events/:id` | Admin | `:id` UUID | `204`, `401`, `403`, `404` |
| `POST` | `/api/events/:id/book` | User / Admin | `{ tickets }` (`>= 1`) | `201 { booking }`, `400`, `401`, `404`, `409` |
| `GET` | `/api/bookings/me` | User / Admin | `?page=1&limit=50` | `200 { bookings, pagination }`, `400`, `401` |
| `POST` | `/api/bookings/:id/cancel` | Booking Owner | `:id` UUID | `200 { booking }`, `401`, `403`, `404`, `409` |

## Design Decisions

- **Conditional `UPDATE` against overselling**: Seat booking executes a single conditional `UPDATE` inside a transaction (`WHERE id = $1 AND deleted_at IS NULL AND starts_at > now() AND seats_available >= $2`) so concurrent requests can never over-allocate capacity.
- **Deterministic lock order**: Both `cancelBooking` and soft-delete (`deleteEvent`) lock the `events` row first (`FOR UPDATE`) before modifying `bookings` or `events`, preventing deadlocks under concurrent cancel-vs-delete races.
- **Soft delete (`deleted_at`)**: Deleting an event sets `deleted_at` so historical bookings and reserved `event_code` values remain intact. For upcoming events, confirmed bookings are cancelled and their seats restored atomically in the same transaction; past events keep their bookings unchanged.
- **Price fixed at booking**: `total_price` is computed in PostgreSQL (`seats * ticket_price::bigint`) during the booking transaction so subsequent admin price edits do not alter existing bookings.
- **Whole INR**: Migration `002_integer_inr_prices.sql` stores `events.ticket_price` as `INTEGER` and `bookings.total_price` as `BIGINT` whole rupees. Prices of `0` render as `Free` in the UI.
- **IST (`Asia/Kolkata`)**: Event and booking dates display in IST (`Asia/Kolkata`). Catalogue date-range filters (`From` / `To`) serialize to `+05:30` start-of-day (`00:00:00+05:30`) and end-of-day (`23:59:59+05:30`) timestamps; admin event forms interpret entered date and time in IST.
- **Pagination**: List, search, and user bookings endpoints share cursor-consistent ordering with tie-breaker `id`, returning `{ page, limit, total, totalPages }` (API `limit` max `50`).
- **Next.js used as a SPA**: All pages use client-side navigation and fetch calls against the Express backend (`next.config.ts` rewrite `/api/:path*` to `BACKEND_INTERNAL_URL`) with no Next.js API routes.

## Known Limitations

- **Two-role access control**: Access control supports only `user` and `admin` roles without fine-grained permissions.
- **JWT role lifetime**: The user's `role` claim is embedded in the signed JWT for up to 2 hours (`2h` expiry); role changes do not take effect until re-login.
- **Token in `localStorage`**: The JWT is persisted in `localStorage` to fit the SPA architecture (more exposed to XSS than `HttpOnly` cookies).
- **No login rate limiting**: `POST /api/auth/login` and `POST /api/auth/register` do not enforce IP or account rate limits.
- **No seat holds or payments**: Seats are allocated directly on confirmation without temporary cart holds or payment gateway settlement (future work).
- **Idempotent admin seed**: Changing `ADMIN_PASSWORD` does not overwrite the password hash of an existing seeded admin user.

## Test Report

See [docs/test-report.md](docs/test-report.md) for full test execution logs and `@vitest/coverage-v8` metrics:
- **Backend**: `16` test files, `117` tests passing (`97.15%` statements, `92.15%` branches, `98.73%` functions, `97.15%` lines).
- **Frontend**: `8` test files, `40` tests passing, strict `tsc --noEmit` passing, production `next build` passing.

## Screenshots

| Landing (Desktop) | Sign In (Desktop) |
| --- | --- |
| ![Landing](docs/screenshots/landing-desktop.png) | ![Login](docs/screenshots/login-desktop.png) |

| Upcoming Events (Desktop) | Booking Dialog (Desktop) |
| --- | --- |
| ![Events](docs/screenshots/events-desktop.png) | ![Booking Dialog](docs/screenshots/booking-dialog-desktop.png) |

| My Bookings (Desktop) | Admin Manage Events (Desktop) |
| --- | --- |
| ![My Bookings](docs/screenshots/my-bookings-desktop.png) | ![Admin](docs/screenshots/admin-desktop.png) |

| Upcoming Events (375px Mobile) |
| --- |
| ![Events Mobile 375px](docs/screenshots/events-mobile-375.png) |

## My AI Usage

- **Google Antigravity & Claude**: Pair-programmed architecture, database schema/migrations, Express backend services and concurrency tests, Next.js SPA pages, accessible modal/focus-trap components, Vitest/RTL suites, and Docker configuration under strict red/green TDD commits. Generated the six local photographic assets under `frontend/public/images/` (`hero-auditorium.jpg`, `cat-concert.jpg`, `cat-conference.jpg`, `cat-sports.jpg`, `cat-theatre.jpg`, `cat-other.jpg`) using the workspace `image-generator` (Nano Banana / Gemini) subagent so all imagery is project-owned and self-hosted without third-party stock licensing dependencies.
- **Superdesign**: Used Superdesign (along with `.superdesign/design-system.md` and canvas drafts with `gemini-3.1-pro` and HTML draft imports) to iterate on the Forest (`#015D47`), Cream (`#FDFDF8`), and Lime (`#E0F354`) visual system, landing hero poster composition, typographic event cards, and full-width photo-filled wordmark footer before writing reusable Next.js components.
- **Reflection**: I primarily used two AI tools: Claude for brainstorming and exploring possible approaches, and Google Antigravity as the coding agent to implement the ideas I reviewed and approved. For the UI, I used design skills to avoid the generic look often associated with AI-generated interfaces.
Some key decisions were made based on practical requirements. For example, I kept ticket prices in whole INR rather than decimals, since this suits the expected pricing format and avoids unnecessary paise-level precision. I also implemented pagination so the event catalogue remains manageable as the number of events grows.
I reviewed the design decisions and critical paths, such as booking concurrency and authorisation, and verified behaviour through tests. Following a test-driven development (TDD) approach helped catch issues early and improve the reliability of the application.
