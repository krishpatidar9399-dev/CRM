# CRM Auto Dialer — Project audit and integration design

## 1. Executive summary

The current repository is a lead management CRM built with React, Vite, TypeScript, Express, Prisma and PostgreSQL. It already supports product groups, lead imports, assignments, user dashboards, administrative reporting and account management. The checked-in schema and routes do not contain an Auto Dialer, telephony provider, call history, expert directory or background calling worker.

The recommended approach is an additive module under the Admin Panel, with a separate background worker and new database tables. Keep the existing lead assignment workflow intact. Health Experts should be database records with department memberships and availability, with no application limit of eight. Actual simultaneous calls remain bounded by provider capacity, budget and expert availability.

This is a source review of the local workspace. Live Railway settings, Neon contents, provider account capabilities, approvals and real calls were not verified. No application code or database records were changed for this report. No tests or builds were run.

## 2. Current architecture

```mermaid
flowchart LR
  A[Admin browser] --> F[React Vite frontend]
  U[User browser] --> F
  F -->|HTTP API and session cookie| B[Express backend]
  B --> P[Prisma]
  P --> D[(PostgreSQL / Neon)]
  B -->|PostgreSQL session store| D
  B --> I[CSV / XLSX import in request]
  I --> P
```

The frontend uses `BrowserRouter`, role based layouts and pages, and fetches the API using `VITE_API_URL` or `/api`. The backend mounts `/api/auth`, `/api/admin` and `/api/user`. Sessions are stored in PostgreSQL through `connect-pg-simple`. The backend starts after database connectivity checks. The Vite development proxy targets the local backend; it does not configure production routing.

### Existing files and responsibilities

| Area | Files | Current responsibility |
| --- | --- | --- |
| Navigation | `frontend/src/App.tsx`, `frontend/src/layouts/AdminLayout.tsx` | Admin routes and sidebar |
| User UI | `frontend/src/layouts/UserLayout.tsx`, `frontend/src/pages/user/*` | Dashboard, fetch and manage assigned leads |
| Admin UI | `frontend/src/pages/admin/*` | Users, products, imports, inventory, limits, HR and MIS |
| Session UI | `frontend/src/context/AuthContext.tsx`, `frontend/src/components/ProtectedRoute.tsx` | Current user state and role based navigation |
| API | `backend/src/app.ts`, `backend/src/routes/index.ts`, `admin.routes.ts`, `user.routes.ts` | Mount and dispatch existing endpoints |
| Business logic | `backend/src/controllers/admin.controller.ts`, `user.controller.ts` | Imports, reports, product groups and assignments |
| Import | `backend/src/services/leadImport.service.ts`, `backend/src/middleware/upload.middleware.ts` | Parse and preview CSV/XLSX, check duplicates |
| Data | `backend/prisma/schema.prisma`, `backend/prisma/migrations/*` | PostgreSQL models and migrations |
| Runtime | `backend/src/server.ts`, `backend/src/config/env.ts`, `backend/src/config/session.ts` | Startup, environment and session persistence |

### Existing data relationships

```mermaid
erDiagram
  User ||--o{ LeadImportBatch : uploads
  ProductGroup ||--o{ LeadImportBatch : groups
  ProductGroup ||--o{ Lead : contains
  LeadImportBatch o|--o{ Lead : imports
  User ||--o{ FetchBatch : fetches
  ProductGroup ||--o{ FetchBatch : groups
  FetchBatch ||--o{ LeadAssignment : contains
  User ||--o{ LeadAssignment : owns
  Lead ||--o| LeadAssignment : assigned_once
  User o|--o{ AuditLog : acts
```

`ProductGroup` has B2B/B2C classification, batch size, daily limit and total fetch limit. `Lead` can hold a phone, email and custom fields. A `LeadAssignment` has one unique lead reference, a user, a fetch batch and a lead status. These statuses describe manual lead work. They should remain independent of automated call outcomes.

### Current operating flow

```mermaid
flowchart TD
  A[Admin selects product group] --> B[Upload CSV or XLSX]
  B --> C[Preview and duplicate warnings]
  C --> D[Confirm import]
  D --> E[Lead inventory in PostgreSQL]
  U[User selects product group] --> F[Fetch batch]
  E --> F
  F --> G[Assigned leads]
  G --> H[User updates lead status]
  H --> I[Audit log and MIS]
```

The fetch operation uses a database transaction, locks the user row and selects unassigned leads with `FOR UPDATE ... SKIP LOCKED`. It checks pending/unread work and quotas. This is useful precedent for transactional allocation, but it is not a call scheduler.

## 3. Findings and gaps

| Priority | Finding | Evidence and consequence | Proposed response |
| --- | --- | --- | --- |
| Blocker | No dialer domain | No campaign, call, IVR, expert or routing models in `schema.prisma`; no corresponding routes or pages | Add separate models, services and admin routes |
| Blocker | No telephony integration | Existing API handles lead management | Integrate a provider only after account capability and compliance checks |
| Blocker | No durable calling worker | Existing server processes HTTP requests | Run a separate worker service with durable jobs and recovery |
| High | Import is synchronous and held in memory | Multer uses memory storage with a 10 MB limit; import parses the workbook and loads existing phones/emails for the group | Use bounded batches and background import for larger files |
| High | Existing duplicate rules are unsuitable for dialer | `normalizePhone` strips non-digits, accepts short numbers, and permits duplicate import by choice | Normalize to a validated canonical number and enforce campaign uniqueness in the database |
| High | Duplicate preview can race with another import | Existing rows are checked before the insert transaction; the schema has no phone uniqueness constraint | Enforce the dialer constraint at write time, including concurrent imports |
| High | Lead statuses cannot describe call lifecycle | `LeadStatus` contains manual outcomes such as `INTERESTED` and `BUSY` | Add independent call states, attempts and routing events |
| Medium | Dashboard performs per-group counts | `getAdminDashboard` issues an additional lead count for each group | Aggregate counts in bounded queries for new dialer statistics |
| Medium | Inventory list is capped | `listLeads` uses `take: 500` | Add pagination for call history and avoid copying this fixed cap |
| Medium | Date boundaries differ | User controller `startOfToday()` uses server local time, while MIS explicitly uses India time | Define campaign schedule and report timezone explicitly, preferably `Asia/Kolkata` |
| Medium | Existing lead import permits email-only records | `analyzeLeadImportFile` accepts a phone or email | Dialer import must require a valid dialable number and report rejected rows |
| Medium | Existing upload mapping can contain repeated column headers | Parsed rows use header strings as object keys | Detect duplicate headers or map by column index |
| Medium | No live call dashboard | Existing pages load API data through fetch | Add polling or an event stream with bounded refresh and stale-state indication |

These are source observations and design gaps. They do not prove a failure in the deployed system. Live row counts, provider behavior and operational capacity need separate verification.

## 4. Target architecture

```mermaid
flowchart LR
  A[Admin UI] --> API[Existing Express API plus dialer module]
  API --> DB[(Neon PostgreSQL)]
  API --> S[Private audio object storage]
  W[Dialer worker service] --> DB
  W --> T[Telephony provider]
  T --> H[Provider event and IVR endpoints]
  H --> DB
  H --> T
  T --> C[Customer call leg]
  T --> E[Expert call leg]
  A -->|Refresh statistics| API
```

Railway can run the API and worker as separate services from the same backend repository. PostgreSQL can hold a durable job table initially. A dedicated queue can be introduced when measured throughput requires it. Store audio in private object storage, keep references and metadata in PostgreSQL, and provide the provider a supported playable reference. Confirm media formats and access lifetime with the provider.

### Calling sequence

```mermaid
sequenceDiagram
  participant A as Admin
  participant API as CRM API
  participant DB as PostgreSQL
  participant W as Worker
  participant P as Provider
  participant C as Customer
  participant E as Expert
  A->>API: Start approved campaign
  API->>DB: Create eligible jobs and change campaign state
  W->>DB: Claim due job within capacity
  W->>P: Request outbound call
  P->>C: Ring customer and play approved audio
  P->>API: Call status and keypad event
  C->>P: Press 1
  P->>API: Request routing decision
  API->>DB: Reserve available expert
  API->>P: Route customer to expert leg
  P->>E: Ring expert
  alt Expert answers
    P->>C: Bridge both legs
    P->>API: Connected and ended events
  else Busy or timeout
    P->>API: Expert attempt failed
    API->>DB: Release reservation and select next
    API->>P: Try next expert while customer remains connected
  end
  P->>API: Final call outcome
  API->>DB: Persist history and release capacity
```

The diagram is a desired flow. Whether a provider can keep the customer leg alive through sequential expert attempts must be demonstrated in a provider trial. If the provider cannot do so, use its supported queue or conferencing flow and disclose the limitation before launch.

## 5. Data model proposal

Use additive Prisma migrations. Names below are proposals, and exact fields can change during implementation.

| Model | Purpose and key fields |
| --- | --- |
| `DialerDepartment` | Name, optional `ProductGroup` reference, active flag |
| `HealthExpert` | Name, normalized business contact number, active flag, availability preference |
| `ExpertDepartment` | Expert and department references, priority, unique membership |
| `ExpertReservation` | Expert, call attempt, state, expiry and release time; prevents simultaneous assignment |
| `DialerCampaign` | Name, product and department references, state, schedule/timezone, concurrency, retry policy, audio reference, creator |
| `DialerAudio` | Object reference, format, duration, size, creation time and uploader |
| `CampaignIvrOption` | Campaign version, digit, action and department reference; unique digit per version |
| `DialerImportBatch` | Filename, uploader, row counts, outcome and rejection summary |
| `CampaignContact` | Campaign, canonical phone, optional existing lead reference, consent reference, eligibility and state; unique campaign plus phone |
| `ContactConsent` | Number, purpose, source, timestamp, evidence reference and withdrawal state |
| `CallAttempt` | Contact, attempt number, provider call ID, timestamps, duration, outcome and digit |
| `CallEvent` | Provider event ID or deduplication key, attempt, event type, timestamp and minimal payload |
| `RoutingAttempt` | Call, expert, sequence, provider leg ID, outcome and timestamps |
| `DialerJob` | Type, state, due time, lease expiry, attempts and related record ID |
| `CallRecording` | Optional provider recording reference, retention date and consent record |

Use indexed campaign/state/due-time fields for jobs, unique provider identifiers where available, and indexes for call history filters. Keep a campaign configuration snapshot when starting so later edits do not alter historical calls. Never make the expert count a fixed array or a fixed UI field.

## 6. Campaign and call behavior

### Campaign lifecycle

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> Ready: Validate configuration and contacts
  Ready --> Running: Start
  Running --> Paused: Pause dispatch
  Paused --> Running: Resume
  Running --> Stopped: Stop
  Paused --> Stopped: Stop
  Running --> Completed: No remaining work
```

Define pause as stopping new dispatches while existing calls finish. Stop cancels undispatched work and specifies whether current calls may finish. Resume reuses existing contacts and never creates duplicate jobs. Validate schedule, consent, audio and department before start. Freeze settings for already dispatched calls.

### Call states and retries

Track queued, dispatching, ringing, answered, IVR active, routing, connected, completed, busy, unanswered, failed and cancelled separately. Keep `answered` and `pressed 1` as facts as well as outcomes so statistics do not double count. Define whether a dashboard count represents contacts or attempts. A completed call can also be answered.

Use bounded retries only for configured transient outcomes, with delay, maximum attempts, allowed calling hours and a fresh eligibility check. Never retry a completed or opted out contact automatically. If a provider request times out after submission, reconcile the provider call before retrying to avoid a duplicate call. Persist state transitions and handle duplicate or late provider events without regressing a terminal state.

### Expert routing

Maintain any number of expert records and many-to-many department memberships. Available, busy and offline should reflect both an admin availability setting and active reservations. Select an eligible expert transactionally, reserve the expert before requesting a leg, and release the reservation on failure, completion or lease expiry. Use round robin or configured priority with fairness. Skip busy experts, wait for the configured ring timeout, and try the next eligible expert while the customer leg remains active. Stop further attempts after a successful bridge. When all experts are unavailable, play the configured wait or callback message and create a callback task only if allowed.

Provider channel limits, phone leg billing and expert capacity still constrain concurrency. Do not start more calls than can be handled within the chosen waiting policy. Expose active reservations and routing history to the admin.

## 7. Proposed APIs and UI

All paths below are proposals under `/api/admin/dialer`. Existing endpoints remain unchanged.

| Method and path | Purpose |
| --- | --- |
| `GET /campaigns`, `POST /campaigns` | List and create campaigns |
| `GET /campaigns/:id`, `PATCH /campaigns/:id` | View and edit eligible configuration |
| `POST /campaigns/:id/import/preview`, `POST /campaigns/:id/import/confirm` | Validate and import contacts |
| `POST /campaigns/:id/start`, `/pause`, `/resume`, `/stop` | Change campaign state |
| `GET /campaigns/:id/stats` | Return counts with explicit contact and attempt definitions |
| `GET /departments`, `POST /departments` | Manage departments |
| `GET /experts`, `POST /experts`, `PATCH /experts/:id` | Manage experts and availability |
| `POST /audio`, `GET /audio` | Upload and select audio |
| `GET /calls`, `GET /calls/:id` | Filter and inspect call and transfer history |

Provider-facing callback and IVR routes should be separate from admin routes and follow the chosen provider's documented integration contract. The exact paths depend on the selected provider.

### File changes during implementation

| Existing file | Planned change |
| --- | --- |
| `frontend/src/App.tsx` | Add Admin routes for campaigns, experts and history |
| `frontend/src/layouts/AdminLayout.tsx` | Add Auto Dialer and Health Expert Management navigation |
| `frontend/src/types/crm.ts` or new `types/dialer.ts` | Add dialer response types, preferably in the new file |
| `backend/src/routes/index.ts` | Mount new dialer routes |
| `backend/src/app.ts` | Mount provider callbacks and dialer API as appropriate |
| `backend/src/config/env.ts` | Add validated provider, storage and worker settings |
| `backend/prisma/schema.prisma` | Add new models and enums without removing existing fields |
| `backend/prisma/migrations/<new>/migration.sql` | Add tables, relations and indexes |
| `backend/package.json` | Add worker entry point and runtime dependencies as needed |

Suggested new files include `frontend/src/pages/admin/AdminAutoDialerPage.tsx`, `AdminHealthExpertsPage.tsx`, `AdminCallHistoryPage.tsx`, `frontend/src/services/dialerApi.ts`, `backend/src/routes/dialer.routes.ts`, `backend/src/controllers/dialer.controller.ts`, `backend/src/services/dialer/`, and `backend/src/worker/dialer.worker.ts`. Split large modules by campaign, import, provider, routing and events. The existing lead import can inform parsing and preview, but its permissive validation and duplicate policy should not be copied unchanged.

## 8. Provider and India launch prerequisites

Exotel is a candidate for a proof of concept. Its documentation describes outbound calls connected to an app flow, IVR digit gathering and contact center callbacks. Those capabilities do not establish that every account supports the required sequential transfer behavior. Confirm the exact product, India mobile coverage, approved caller identity, concurrent channels, DTMF, uploaded audio, status events, bridge behavior and no-answer timeout in writing and in a trial.

Sources reviewed

- [Exotel outbound call to an app](https://docs.exotel.com/voice-apis/outbound-call-to-connect-a-customer-to-an-app?open=browser)
- [Exotel Gather](https://developer.exotel.com/docs/exoml/verbs/gather)
- [Exotel contact center APIs](https://developer.exotel.com/docs/contact-center/overview)
- [Exotel published business phone plans](https://exotel.com/pricing/business-phone-system/)
- [TRAI advice to senders](https://www.trai.gov.in/advice-to-senders)
- [TRAI advice to telemarketers](https://www.trai.gov.in/advice-telemarketers)
- [TRAI consent guidance](https://www.trai.gov.in/manage-your-consent)

Published Exotel plans list packages and credits, but a production quote is needed for outbound minutes, each bridged leg, number rental, recording, storage, channels, taxes and minimum commitments. Estimate cost using expected attempts, answered minutes and expert leg minutes. Obtain the quote before committing to a concurrency target.

Before live calling, confirm current TRAI rules with the provider and compliance adviser, including sender and telemarketer registration, applicable DLT processes, purpose specific consent, preferences, permitted calling windows, caller identity and opt outs. Record consent evidence and suppress withdrawn contacts. Confirm recording disclosure, retention and product claim requirements for Ayurvedic promotions. Regulations and provider terms can change, so obtain current approval before launch.

## 9. Delivery phases

1. **Discovery and provider trial** — Confirm provider capability, commercial terms, consent process and the expected call volume. Demonstrate one consented test call with IVR and two sequential experts.
2. **Database and campaign API** — Add models and migrations in a development database. Implement campaign states, contact validation, import preview, eligibility and audit events. Review migrations before production deployment.
3. **Admin screens** — Add campaign list and editor, upload preview, audio selection, expert management, live counters and history filters. Show loading, empty, error and stale states.
4. **Worker and provider** — Add durable claims, leases, concurrency accounting, retries, scheduling and provider adapter. Handle uncertain submissions through reconciliation.
5. **IVR and routing** — Implement digit mappings, expert reservations, sequential attempts, bridge completion and fallback. Record each leg outcome.
6. **Operations and rollout** — Add metrics, queue lag, provider error counts, cost reporting, alerts and runbooks. Enable a small approved campaign first, then increase volume based on observed capacity.

Deploy additive migrations before enabling the module. Keep existing CRM routes and tables in place. Use a feature toggle for rollout. Roll back application behavior by disabling dispatch and allowing active calls to drain. Preserve call records and review any schema rollback separately.

## 10. Verification plan

- Import valid and invalid CSV/XLSX, duplicate formats, repeated headers and concurrent imports.
- Confirm same campaign numbers cannot be dispatched twice through concurrent workers, restart or a delayed provider response.
- Exercise start, pause, resume, stop and scheduling around India date boundaries.
- Simulate answered, busy, no answer, failure, digit 1, unknown digit and no input.
- Verify expert busy, timeout, successful bridge, all unavailable and reservation expiry.
- Replay duplicate and out of order provider events and verify final state and counts.
- Confirm role based admin navigation and existing lead, user and reporting workflows remain functional.
- Validate provider trial behavior and costs with consented test numbers before a production campaign.

## 11. Open decisions

Choose the provider contract and account capabilities, the consent evidence source, the business calling schedule, maximum attempts, no expert fallback and retention period. Decide whether existing leads are copied by reference or imported as campaign contacts, and whether a connected call should create a separate CRM activity. These choices should be explicit before implementing production dispatch.
