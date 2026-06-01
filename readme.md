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
