# Auto Dialer implementation status

## Implemented

- Admin > Auto Dialer is available at `/admin/auto-dialer` as an offline browser simulation.
- The page accepts pasted numbers or the first column of a CSV, shows validation counts, and lets admins add experts without a fixed count.
- Start, Pause, Resume and Stop control simulated calls. The page displays statistics and recent events.
- The browser uses a copy of the engine in `frontend/src/lib/mockDialerEngine.ts`. Keep both copies aligned when changing simulation behavior.

- `backend/src/services/dialer/mockEngine.ts` contains an offline, deterministic campaign simulator with virtual time, concurrency, start/pause/resume/stop, simulated outcomes, keypad actions and sequential expert selection.
- The simulator accepts any number of experts and filters by department. It uses supplied scenario outcomes and never places a call.
- `backend/tests/dialerMockEngine.test.ts` covers campaign controls, suppressed contacts, simulated outcomes, expert fallback and more than eight experts.

## Verification

- `npm run build` in `backend` passed.
- `npx tsx --test tests/dialerMockEngine.test.ts` passed all five tests.
- The backend package has no lint script. Lint was not run.
- `npm run build` in `frontend` passed.

## Not implemented

The backend simulator has no HTTP routes or worker. The browser page keeps state only until the admin leaves the page. Expert outcomes are resolved in memory without live reservations or elapsed ringing time. XLSX and real calling are unavailable.

The following requested work remains open

- Additive Prisma models, migrations and mock seed data
- Campaign APIs and persistent state transitions
- CSV/XLSX streaming import, mapping, validation, rejection downloads and lead references
- E.164 mobile normalization, database uniqueness and suppression persistence
- Durable worker, leases, concurrency and rate accounting, schedules, retries and reconciliation
- Provider event processing, IVR, persistent routing reservations and call history
- Provider integration, access control and webhook verification
- Persistent admin workflows, live monitoring, expert management, dispositions and reporting
- Compliance configuration, consent evidence, audio storage and cost estimation
- Integration, concurrency, restart, frontend and end to end tests
- Deployment and rollback documentation for the complete system

## External decisions and checks

The provider account, approved caller identities, capacity, bridging behavior, prices and regulatory requirements need confirmation before any live calls. No provider account or production database was accessed. No real calls were made.

## Existing application

Admin navigation and routes now include the offline simulation page. Existing lead workflows, database schema and migrations remain unchanged.
