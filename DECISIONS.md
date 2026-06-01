# Design Decisions & Trade-offs

## Technology choices

| Choice              | Rationale                                                                                                                                        |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| NestJS + TypeScript | Explicit module system enforces boundaries at the framework level; DI makes testing straightforward                                              |
| MikroORM            | Strong TypeScript support; `UnderscoreNamingStrategy` eliminates manual `fieldName` decorators; unit-of-work pattern keeps transactions explicit |
| PostgreSQL          | `jsonb` for arbitrary webhook payloads; ACID transactions for idempotency write                                                                  |
| JWT (stateful)      | Sessions are stored in `sessions` table so tokens can be revoked server-side without a token blacklist                                           |
| bcrypt (10 rounds)  | Safe default; can be bumped to 12+ without code changes                                                                                          |
| uuid v4 for IDs     | No central sequence, no ordering leakage, safe for distributed writes                                                                            |

---

## Module boundaries

```
AppModule
├── AuthModule      → users, sessions, JWT strategy
├── ProfileModule   → read-only user profile (depends on User entity)
└── WebhooksModule  → raw_events + idempotency_keys (zero knowledge of balance/ledger)
```

Each module registers its own entities via `MikroOrmModule.forFeature([...])` and owns the corresponding repositories. `ProfileModule` accesses the `User` entity directly (not via `AuthModule`) — sharing a low-level entity is acceptable; sharing a service would not be. This makes future extraction to separate services straightforward.

---

## Idempotency design

Idempotency is stored in a dedicated `idempotency_keys` table, separate from `raw_events`.  
Rationale: separation of concerns — persistence (raw_events) vs. deduplication (idempotency_keys).

The unique constraint on `(key, brandId, provider, eventType)` means:

- The same key from two different tenants is **not** considered a duplicate (tenant isolation).
- The same key from the same tenant for PSP and GSP is **not** a duplicate (different adapter types).

On first call, both rows are written in a **single database transaction** so there is no window where a crash could leave an orphaned idempotency key or an unrecorded event.

On replay, the cached `responseStatus` and `responseBody` are returned verbatim, which satisfies the "same response for same key" contract that most PSPs expect.

---

## Tenant isolation

`brandId` is set at registration time and embedded in the JWT payload. All downstream writes (sessions, raw_events, idempotency_keys) always carry `brandId`.

Webhook endpoints require an explicit `x-brand-id` header because PSP/GSP callbacks originate from external systems that cannot authenticate as a user. In a production system this header would be validated against a signed HMAC shared secret per provider+tenant.

---

## No balance updates in adapters

`WebhooksService` is intentionally persistence-only. It has no dependency on any balance, account, or ledger service. Downstream processing (e.g. updating a ledger) would be triggered by a worker reading from `raw_events` (outbox pattern) — outside the scope of this service.

---

## Observability

Every inbound HTTP request gets a `correlationId` (taken from `x-request-id` header or generated as uuid). The ID is attached to:

- all log lines for that request
- all error response bodies

For production, the next step would be to propagate the correlation ID into MikroORM debug logs and any downstream HTTP calls.

---

## Session management

Sessions are stored in the database to allow server-side revocation (e.g. logout, password change). The JWT payload contains `jti` which is looked up on every protected request. This adds one DB read per authenticated call — acceptable for MVP; a Redis cache can be added later to eliminate it.

---

## Schema management

Schema updates are applied manually via `npx mikro-orm migration:up`.  
There is no auto-sync at runtime — `orm.schema.updateSchema()` was intentionally removed from `main.ts` to avoid accidental destructive changes in production.  
Migrations are generated with `npx mikro-orm migration:create` and stored in `src/migrations/`.  
For tests, `orm.schema.refreshDatabase()` is called in `bootstrapTestApp()` for a clean state per suite.

---

## What was intentionally omitted

| Feature                               | Why omitted                                                 |
| ------------------------------------- | ----------------------------------------------------------- |
| Refresh tokens                        | Out of scope for MVP; session expiry covers the requirement |
| Webhook signature verification (HMAC) | Nice-to-have; documented as the next step for production    |
| Rate limiting                         | Infrastructure concern (API gateway / reverse proxy)        |
| Pagination on events                  | No read endpoint for events in scope                        |
| Soft deletes                          | Not required by the spec                                    |
