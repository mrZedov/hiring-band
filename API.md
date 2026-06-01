# API Reference

Base URL: `http://localhost:3000`

OpenAPI (Swagger UI): `http://localhost:3000/api`

All error responses follow the shape:

```json
{
  "statusCode": 400,
  "timestamp": "2026-05-29T10:00:00.000Z",
  "path": "/auth/login",
  "correlationId": "uuid-or-null",
  "message": "human-readable error"
}
```

---

## Auth

### POST /auth/register

Register a new user. `brandId` is the tenant identifier.

**Request**

```http
POST /auth/register
Content-Type: application/json

{
  "email": "alice@example.com",
  "password": "super-secret-8+",
  "brandId": "brand-alpha"
}
```

**Response 201**

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "email": "alice@example.com",
  "brandId": "brand-alpha"
}
```

**Errors**

- `400` – validation failure (e.g. email format, password < 8 chars)
- `409` – email already registered

---

### POST /auth/login

Obtain a JWT access token.

**Request**

```http
POST /auth/login
Content-Type: application/json

{
  "email": "alice@example.com",
  "password": "super-secret-8+"
}
```

**Response 200**

```json
{
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

**Errors**

- `401` – invalid credentials

---

## Profile

### GET /profile/me

Returns the authenticated user's profile. Requires `Authorization: Bearer <token>`.

**Request**

```http
GET /profile/me
Authorization: Bearer eyJhbGci...
```

**Response 200**

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "email": "alice@example.com",
  "brandId": "brand-alpha",
  "createdAt": "2026-05-29T10:00:00.000Z"
}
```

**Errors**

- `401` – missing or expired token

---

## Webhooks

Both PSP and GSP endpoints share the same contract. Callbacks are:

- persisted to `raw_events`
- deduplicated via `idempotency_keys` (scoped to `key + brandId + provider + eventType`)
- **never** applied directly to any balance — this module is persistence-only

### Required headers

| Header              | Description                               |
| ------------------- | ----------------------------------------- |
| `x-idempotency-key` | Unique identifier provided by the PSP/GSP |
| `x-brand-id`        | Tenant identifier (e.g. `brand-alpha`)    |

### POST /webhooks/psp/:provider

`:provider` – e.g. `stripe`, `paypal`

**Request**

```http
POST /webhooks/psp/stripe
Content-Type: application/json
x-idempotency-key: evt_1Pxyz_abc123
x-brand-id: brand-alpha

{
  "type": "payment_intent.succeeded",
  "data": {
    "object": {
      "id": "pi_abc123",
      "amount": 5000,
      "currency": "usd"
    }
  }
}
```

**Response 201** (new event saved)

```json
{
  "received": true,
  "provider": "stripe",
  "eventType": "psp"
}
```

**Response 201** (duplicate – idempotent replay, same response as original)

```json
{
  "received": true,
  "provider": "stripe",
  "eventType": "psp"
}
```

---

### POST /webhooks/gsp/:provider

`:provider` – e.g. `adyen`, `checkout`

**Request**

```http
POST /webhooks/gsp/adyen
Content-Type: application/json
x-idempotency-key: notif-789xyz
x-brand-id: brand-alpha

{
  "live": "false",
  "notificationItems": [
    {
      "NotificationRequestItem": {
        "eventCode": "AUTHORISATION",
        "success": "true",
        "pspReference": "9914694369098602"
      }
    }
  ]
}
```

**Response 201** (new event saved)

```json
{
  "received": true,
  "provider": "adyen",
  "eventType": "gsp"
}
```

**Response 201** (duplicate – idempotent replay, same response as original)

```json
{
  "received": true,
  "provider": "adyen",
  "eventType": "gsp"
}
```

**Errors (both webhook endpoints)**

- `400` – missing `x-idempotency-key` or `x-brand-id`
