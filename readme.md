# Hiring Band — Backend Service

## Quick start (single command)

```bash
# 1. Copy env config
cp .env.example .env

# 2. Start database + app
docker-compose up --build
```

App: http://localhost:3000  
Swagger UI: http://localhost:3000/api

## Running locally (without Docker for the app)

```bash
# Prerequisites: Node 20+, running PostgreSQL

cp .env.example .env        # then edit DATABASE_URL, JWT_SECRET
npm install
npm run start:dev
```

## Tests

```bash
# Unit tests (no database required)
npm test

# Integration / e2e tests (requires PostgreSQL)
# The docker-compose db service creates hiring_band_test automatically
docker-compose up db -d
npm run test:e2e
```

### Test database

`docker-compose up db` starts PostgreSQL on port 5432 and runs
`docker/init-test-db.sql` which creates the `hiring_band_test` database.

Override the URL with:

```bash
TEST_DATABASE_URL=postgres://... npm run test:e2e
```

---

## Project structure

```
src/
  entities/          shared MikroORM entities (users, sessions, raw_events, idempotency_keys)
  common/            guards, filters, interceptors, decorators
  auth/              POST /auth/register  POST /auth/login
  profile/           GET /profile/me
  webhooks/          POST /webhooks/psp/:provider  POST /webhooks/gsp/:provider
test/
  idempotency.e2e-spec.ts   callback deduplication
  tenant-leakage.e2e-spec.ts  cross-tenant isolation
```

See [API.md](API.md) for full request/response examples.  
See [DECISIONS.md](DECISIONS.md) for design choices and trade-offs.

---

## Original assignment

Assignment: Backend Engineer
Goal
Build a small backend service that demonstrates:
identity basics;
safe PSP/GSP callback handling;
readiness for future ledger integration.
Suggested effort: 4-8 hours.
What to Build
Use NestJS + TypeScript (preferred).
Implement modules/endpoints:
identity
POST /auth/register
POST /auth/login
GET /profile/me
psp-callback-stub
POST /webhooks/psp/:provider
gsp-callback-stub
POST /webhooks/gsp/:provider
Mandatory Requirements
Save callback events to raw_events (or outbox-like table);
idempotency for repeated callbacks;
tenant isolation (brandId);
no direct balance updates in PSP/GSP adapters.
structured error responses with clear status codes.
Minimal data model:
users
sessions
raw_events
idempotency_keys
Tests
at least 1 unit test for use-case/business logic;
integration test for callback idempotency;
tenant leakage test (brandA cannot access brandB data).
Non-Functional Expectations
clear module boundaries (identity, callbacks, persistence);
basic observability hooks (at least request/correlation id in logs);
deterministic local run flow (single command if possible).
Expected Deliverables
repository with setup/run instructions;
API.md with request examples;
DECISIONS.md with design choices and trade-offs.
Acceptance Criteria
duplicate callbacks are safely ignored or deduplicated;
callback payload is persisted for later processing;
tenant context is validated and applied in storage queries;
project can be run and tested by reviewer from README only.
Nice to Have
OpenAPI spec generation;
docker-compose for app + database;
contract test for webhook payload schema.
Evaluation
API/module boundaries;
reliability of callback handling;
multi-tenant discipline;
practicality for MVP delivery.
