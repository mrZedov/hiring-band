import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { MikroORM } from '@mikro-orm/core';
import { bootstrapTestApp, clearDatabase } from './helpers/bootstrap';
import { RawEvent } from '../src/entities/raw-event.entity';
import { IdempotencyKey } from '../src/entities/idempotency-key.entity';

describe('Webhook idempotency (e2e)', () => {
  let app: INestApplication;
  let orm: MikroORM;

  beforeAll(async () => {
    ({ app, orm } = await bootstrapTestApp());
  });

  beforeEach(async () => {
    await clearDatabase(orm);
  });

  afterAll(async () => {
    await app.close();
  });

  it('first callback saves event and returns 201', async () => {
    const res = await request(app.getHttpServer())
      .post('/webhooks/psp/stripe')
      .set('x-idempotency-key', 'idem-key-001')
      .set('x-brand-id', 'brand-a')
      .send({ type: 'payment.succeeded', amount: 5000 });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ received: true, provider: 'stripe', eventType: 'psp' });

    const events = await orm.em.fork().find(RawEvent, {});
    expect(events).toHaveLength(1);
    expect(events[0].payload).toMatchObject({ type: 'payment.succeeded', amount: 5000 });
  });

  it('duplicate callback (same idempotency key + brandId) returns cached response without inserting a new event', async () => {
    const headers = {
      'x-idempotency-key': 'idem-key-002',
      'x-brand-id': 'brand-a',
    };
    const payload = { type: 'charge.created', amount: 100 };

    const first = await request(app.getHttpServer())
      .post('/webhooks/psp/stripe')
      .set(headers)
      .send(payload);
    expect(first.status).toBe(201);

    const second = await request(app.getHttpServer())
      .post('/webhooks/psp/stripe')
      .set(headers)
      .send(payload);

    expect(second.status).toBe(first.status);
    expect(second.body).toEqual(first.body);

    const events = await orm.em.fork().find(RawEvent, {});
    expect(events).toHaveLength(1);

    const keys = await orm.em.fork().find(IdempotencyKey, {});
    expect(keys).toHaveLength(1);
  });

  it('same idempotency key for a different brandId is treated as a distinct event', async () => {
    const sharedKey = 'idem-key-003';

    await request(app.getHttpServer())
      .post('/webhooks/psp/stripe')
      .set('x-idempotency-key', sharedKey)
      .set('x-brand-id', 'brand-a')
      .send({ type: 'refund.created' });

    await request(app.getHttpServer())
      .post('/webhooks/psp/stripe')
      .set('x-idempotency-key', sharedKey)
      .set('x-brand-id', 'brand-b')
      .send({ type: 'refund.created' });

    const events = await orm.em.fork().find(RawEvent, {});
    expect(events).toHaveLength(2);
  });

  it('GSP callbacks are idempotent independently of PSP callbacks', async () => {
    const key = 'idem-key-004';
    const headers = { 'x-idempotency-key': key, 'x-brand-id': 'brand-a' };

    await request(app.getHttpServer()).post('/webhooks/psp/paypal').set(headers).send({});
    await request(app.getHttpServer()).post('/webhooks/gsp/adyen').set(headers).send({});

    const events = await orm.em.fork().find(RawEvent, {});
    expect(events).toHaveLength(2);
  });

  it('returns 400 when x-idempotency-key is missing', async () => {
    const res = await request(app.getHttpServer())
      .post('/webhooks/psp/stripe')
      .set('x-brand-id', 'brand-a')
      .send({});

    expect(res.status).toBe(400);
  });

  it('returns 400 when x-brand-id is missing', async () => {
    const res = await request(app.getHttpServer())
      .post('/webhooks/psp/stripe')
      .set('x-idempotency-key', 'some-key')
      .send({});

    expect(res.status).toBe(400);
  });
});

