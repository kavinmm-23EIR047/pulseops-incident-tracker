# PulseOps — Service Health & Incident Tracker

PulseOps is a full-stack MERN (**MongoDB, Express.js, React.js, Node.js**) application for engineering and DevOps teams to register monitored microservices, report and triage production/staging incidents, and automatically track service health status and Mean Time to Resolve (MTTR).

---

## Problem Statement

Early-stage engineering teams often track service outages and incident triage across scattered chat messages and spreadsheets. PulseOps centralizes service ownership, incident workflows (`Investigating` → `Identified` → `Monitoring` → `Resolved`), and automated service health status synchronization in one lightweight operational console.

---

## Core Features & Workflows

- **Operational Overview Dashboard**:
  - Live KPI summary cards powered by MongoDB aggregations (Operational Services, Active Triage Queue, Downstream Blast Risk, Average MTTR).
  - **Priority Triage Queue (Binary Max-Heap)**: Ranks open incidents in $O(n \log n)$ using a deterministic urgency score combining severity (`P1`–`P3`), environment blast radius (`production` > `staging` > `development`), workflow stage, and incident age.
  - **Dependency & Blast Radius Map (Graph Algorithms)**:
    - **DFS Cycle Detection**: Rejects circular service dependencies (`400 Bad Request`) when creating or editing services.
    - **Kahn's Topological Sort**: Groups services into dependency tiers (`Tier 0 Core` → `Tier 1+ Downstream`).
    - **BFS Blast Radius Traversal**: Computes direct and transitive downstream impacted services when an upstream service degrades or goes down.
  - Service Health Matrix with pulsing status indicators and upstream risk flags.
- **Automated Service Health Synchronization**:
  - Opening a `P1` incident automatically transitions the parent service to `outage`.
  - Opening `P2` or `P3` incidents transitions the service to `degraded`.
  - Resolving or removing all active incidents automatically restores the service to `operational` and records `resolvedAt`.
- **Incidents Console**:
  - Create, triage, update status, record `rootCause` and `resolutionNotes`, or delete incidents.
  - Filter by status, severity (`P1`–`P3`), target service, or keyword search with pagination.
- **Services Catalog**:
  - Register, edit, search, and filter services across `production`, `staging`, and `development`.
  - Duplicate service protection (`name + environment` uniqueness returns `409 Conflict`).
  - Safe deletion guard blocks deleting a service while it still has active unresolved incidents (`409 Conflict`).
- **Validation & Error Handling**:
  - Schema-level request validation via `zod` on all write endpoints.
  - Centralized Express error middleware normalizing `ZodError`, Mongoose `ValidationError`, malformed `ObjectId` (`CastError`), and MongoDB duplicate key (`11000`) errors into consistent JSON responses.

---

## Technologies Used

- **Frontend**: React 19, Vite, Lucide Icons, Fraunces + DM Sans + IBM Plex Mono typography, Light/Dark Theme CSS Variables
- **Backend**: Node.js, Express.js, Zod, Helmet, CORS, Custom DSA Triage & Graph Engine (`MaxHeap`, BFS, DFS, Kahn's Topological Sort)
- **Database**: MongoDB, Mongoose ODM
- **Testing**: Vitest, Supertest

---

## Application Architecture

```mermaid
flowchart LR
  UI["React + Vite Client (localhost:5173)"] -->|"REST JSON /api/v1/*"| API["Express API Server (localhost:5000)"]
  API -->|"Zod Validation & Middleware"| CTRL["Controllers & HealthSync Service"]
  CTRL -->|"Mongoose ODM & Aggregations"| DB[("MongoDB (pulseops)")]
```

### Project Structure

```text
.
├── package.json                  # Root orchestration scripts
├── server/
│   ├── .env.example              # Backend environment template
│   ├── src/
│   │   ├── app.js                # Express app setup (middleware, routes, error handler)
│   │   ├── server.js             # DB connection & HTTP lifecycle
│   │   ├── seed.js               # Sample DevOps services & incidents seeder
│   │   ├── config/               # Env loader & Mongoose connection helpers
│   │   ├── algorithms/           # Max-Heap priority queue, BFS blast radius, DFS cycle check, Kahn's sort
│   │   ├── models/               # Service (with DAG dependencies) & Incident schemas
│   │   ├── controllers/          # Dashboard, Service, and Incident handlers
│   │   ├── services/             # Deterministic service health sync logic
│   │   ├── validators/           # Zod request schemas & ObjectId middleware
│   │   ├── middleware/           # 404 & centralized error handler
│   │   ├── routes/               # /api/v1 route definitions
│   │   └── utils/                # AppError & asyncHandler
│   └── tests/
│       └── api.test.js           # Vitest + Supertest integration & unit suite
└── client/
    ├── .env.example              # Frontend API base URL template
    └── src/
        ├── api/client.js         # Centralized fetch wrapper & ApiError
        ├── components/           # Overview, Incidents, Services tabs & modals
        ├── utils/formatters.js   # Relative time, MTTR, and error formatters
        ├── App.jsx               # Main application shell & state orchestration
        └── index.css             # Dark-theme operational dashboard styles
```

---

## Setup & Installation

### Prerequisites

- **Node.js** v20+ and **npm**
- **MongoDB** running locally on `mongodb://127.0.0.1:27017` (or a MongoDB Atlas URI)

### 1. Clone and install dependencies

```bash
git clone <your-github-repo-url>
cd pulseops
npm run install:all
```

### 2. Configure environment variables

Copy `server/.env.example` to `server/.env` (and adjust `MONGODB_URI` if using MongoDB Atlas):

```bash
cp server/.env.example server/.env
```

`server/.env` variables:

```env
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/pulseops
MONGODB_TEST_URI=mongodb://127.0.0.1:27017/pulseops_test
CLIENT_ORIGIN=http://localhost:5173
NODE_ENV=development
```

### 3. Seed sample data

```bash
npm run seed
```

---

## Running the Application

Start both the Express API (`http://localhost:5000`) and React frontend (`http://localhost:5173`):

```bash
npm run dev
```

Or run them separately:

```bash
npm run dev:server
npm run dev:client
```

### Running Tests

```bash
npm test
```

The Vitest + Supertest suite validates health checks, Zod validation, duplicate detection, incident-to-service status synchronization, safe delete guards, and malformed `ObjectId` handling against `MONGODB_TEST_URI`.

---

## API Overview (`/api/v1`)

- `GET /health` — API liveness and MongoDB readiness check
- `GET /meta` — Authoritative model enums and Max-Heap triage weights
- `GET /dashboard/summary` — Aggregated service counts, open severities, MTTR, triage queue, and topological blast radius
- `GET /services` — List/filter services (`environment`, `status`, `search`)
- `POST /services` — Register a new service
- `POST /services/:id/probe` — Execute live HTTP probe against `endpointUrl` and persist latency/status in MongoDB
- `PATCH /services/:id` — Update service details
- `DELETE /services/:id` — Delete service (blocked with `409` if active incidents exist)
- `GET /incidents` — List/filter/paginate incidents (`status`, `severity`, `serviceId`, `search`, `sort`, `page`, `limit`)
- `GET /incidents/:id` — Detailed incident diagnostics, urgency breakdown, BFS blast radius, related history, and Markdown postmortem
- `POST /incidents` — Report a new incident and sync parent service health
- `PATCH /incidents/:id` — Triage/resolve incident and sync parent service health
- `DELETE /incidents/:id` — Delete incident and sync parent service health

---

## Screenshots / Demonstration

> **[TODO before submission]**: Add screenshots of the **Overview**, **Incidents Console**, and **Services Catalog** views (plus a link to a 60–90 second walkthrough recording).

---

## AI Development Experience (Code0)

> **[TODO — Complete after running these tasks in VS Code with `frigga.code0`]**: Replace each placeholder below with the exact tasks you ran using the **Code0 VS Code extension**, what you independently tested/verified, and the final outcome.

### Activity 1: Codebase & Request-Flow Understanding
- **How Code0 helped**: `[Describe how you used Code0 to inspect routes, controllers, and Mongoose models]`
- **Independently verified**: `[Explain how you traced a request end-to-end and verified responses via curl/browser]`
- **Outcome**: `[What you learned or clarified]`

### Activity 2: Feature Enhancement / Component Development
- **How Code0 helped**: `[Describe a feature/component you added or refined with Code0, e.g., incident sorting or service uptime metric]`
- **Independently verified**: `[How you tested valid & invalid inputs in UI and API]`
- **Outcome**: `[Final working behavior]`

### Activity 3: Debugging or Edge-Case Handling
- **How Code0 helped**: `[Describe an edge case or bug you investigated with Code0]`
- **Independently verified**: `[What you caught, fixed, or confirmed manually]`
- **Outcome**: `[Resulting fix]`

### Activity 4: Automated Testing & Refactoring
- **How Code0 helped**: `[Describe additional Vitest/Supertest cases or cleanups done with Code0]`
- **Independently verified**: `[Confirmed with npm test output]`
- **Outcome**: `[Updated test coverage / cleaner module]`

---

## Known Limitations

- **Single-Workspace Demo Scope**: Authentication and role-based access control (RBAC) are omitted so reviewers can immediately test all workflows without login friction.
- **Manual Health State vs. Active Polling**: Service health transitions are driven by reported incidents rather than an automated background HTTP cron prober.
- **On-Demand Aggregations**: Dashboard metrics compute directly from MongoDB on request rather than using a separate cache layer.
