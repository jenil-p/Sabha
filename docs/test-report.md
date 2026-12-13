# Test Report

Verified on clean working-tree code across both `backend/` and `frontend/`.

## Backend (`npm run test:coverage`)

Ran `cd backend && npm run test:coverage` (`vitest run --coverage`) against PostgreSQL 17 on host port `5433` (`tickets_test` database, automatically reset and migrated per run via [backend/tests/globalSetup.ts](../backend/tests/globalSetup.ts)).

```text
> event-ticket-booking-backend@0.1.0 test:coverage
> vitest run --coverage

 RUN  v3.2.7 D:/projects/Incubyte/backend
      Coverage enabled with v8

 ✓ tests/login.test.ts (6 tests) 2874ms
 ✓ tests/bookingsCancel.test.ts (8 tests) 2064ms
 ✓ tests/register.test.ts (7 tests) 1898ms
 ✓ tests/adminSeed.test.ts (5 tests) 1994ms
 ✓ tests/bookingsBook.test.ts (8 tests) 1368ms
 ✓ tests/bookingsMe.test.ts (6 tests) 958ms
 ✓ tests/eventsDelete.test.ts (8 tests) 832ms
 ✓ tests/eventsList.test.ts (7 tests) 803ms
 ✓ tests/eventsSearch.test.ts (8 tests) 894ms
 ✓ tests/eventsUpdate.test.ts (8 tests) 812ms
 ✓ tests/eventsAddSeats.test.ts (7 tests) 854ms
 ✓ tests/eventsCreate.test.ts (7 tests) 781ms
 ✓ tests/schema.constraints.test.ts (13 tests) 388ms
 ✓ tests/priceMigration.test.ts (3 tests) 313ms
 ✓ tests/authMiddleware.test.ts (9 tests) 353ms
 ✓ tests/errorHandling.test.ts (5 tests) 223ms

 Test Files  16 passed (16)
      Tests  115 passed (115)
   Duration  66.33s
```

### Backend Coverage (`@vitest/coverage-v8`)

```text
-------------------|---------|----------|---------|---------|-------------------
File               | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s
-------------------|---------|----------|---------|---------|-------------------
All files          |   97.12 |     91.9 |   98.73 |   97.12 |
 src               |      70 |       50 |      50 |      70 |
  app.ts           |    91.3 |      100 |     100 |    91.3 | 18-19
  server.ts        |       0 |        0 |       0 |       0 | 1-9
 src/config        |   92.85 |       75 |     100 |   92.85 |
  env.ts           |   92.85 |       75 |     100 |   92.85 | 19
 src/controllers   |     100 |      100 |     100 |     100 |
 src/db            |   85.29 |    42.85 |     100 |   85.29 |
  pool.ts          |   83.33 |        0 |     100 |   83.33 | 6
  seedAdmin.ts     |   85.71 |       50 |     100 |   85.71 | 32-35
 src/middleware    |   96.87 |    95.12 |     100 |   96.87 |
  authMiddleware   |    93.1 |     91.3 |     100 |    93.1 | 26-27,36-37
  errorHandler.ts  |     100 |      100 |     100 |     100 |
 src/repositories  |   97.56 |    90.65 |     100 |   97.56 |
  bookingRepo      |   96.64 |    85.36 |     100 |   96.64 | 192-193,206-207
  eventRepo        |    98.4 |    94.64 |     100 |    98.4 | 203-204,333-334
  userRepository   |   96.82 |       90 |     100 |   96.82 | 90-91
 src/routes        |     100 |      100 |     100 |     100 |
 src/services      |   98.46 |    94.11 |     100 |   98.46 |
  adminSeedService |     100 |    88.23 |     100 |     100 | 23-24
  authService.ts   |   96.77 |    91.66 |     100 |   96.77 | 90-91
  bookingService   |     100 |      100 |     100 |     100 |
  eventService.ts  |   97.14 |    95.23 |     100 |   97.14 | 91-92
-------------------|---------|----------|---------|---------|-------------------
```

## Frontend (`typecheck`, `npm test`, `npm run build`)

Ran `cd frontend && npm run typecheck && npm test && npm run build`:

```text
> event-ticket-booking-frontend@0.1.0 typecheck
> tsc --noEmit

> event-ticket-booking-frontend@0.1.0 test
> vitest run

 RUN  v5.1.2 D:/projects/Incubyte/frontend

 ✓ tests/redirect.test.ts (2 tests) 22ms
 ✓ tests/api.test.ts (6 tests) 70ms
 ✓ tests/modal-dialog.test.tsx (3 tests) 589ms
 ✓ tests/landing.test.tsx (3 tests) 1136ms
 ✓ tests/bookings.test.tsx (5 tests) 1375ms
 ✓ tests/events.test.tsx (7 tests) 2326ms
 ✓ tests/auth-and-protection.test.tsx (9 tests) 2680ms
 ✓ tests/admin.test.tsx (5 tests) 3298ms

 Test Files  8 passed (8)
      Tests  40 passed (40)
   Duration  16.17s

> event-ticket-booking-frontend@0.1.0 build
> next build

Route (app)
┌ ○ /
├ ○ /_not-found
├ ○ /admin
├ ○ /bookings
├ ○ /events
├ ○ /login
└ ○ /register
```
