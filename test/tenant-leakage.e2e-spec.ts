import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { MikroORM } from '@mikro-orm/core';
import { bootstrapTestApp, clearDatabase } from './helpers/bootstrap';
import { RawEvent } from '../src/entities/raw-event.entity';

describe('Tenant isolation / leakage prevention (e2e)', () => {
  let app: INestApplication;
  let orm: MikroORM;

  const BRAND_A = 'brand-alpha';
  const BRAND_B = 'brand-beta';

  beforeAll(async () => {
    ({ app, orm } = await bootstrapTestApp());
  });

  beforeEach(async () => {
    await clearDatabase(orm);
  });

  afterAll(async () => {
    await app.close();
  });

  it('raw_events are stored with the correct brandId', async () => {
    await request(app.getHttpServer())
      .post('/webhooks/psp/stripe')
      .set('x-idempotency-key', 'k1')
      .set('x-brand-id', BRAND_A)
      .send({ type: 'payment.succeeded' });

    await request(app.getHttpServer())
      .post('/webhooks/psp/stripe')
      .set('x-idempotency-key', 'k2')
      .set('x-brand-id', BRAND_B)
      .send({ type: 'refund.created' });

    const brandAEvents = await orm.em.fork().find(RawEvent, { brandId: BRAND_A });
    const brandBEvents = await orm.em.fork().find(RawEvent, { brandId: BRAND_B });

    expect(brandAEvents).toHaveLength(1);
    expect(brandBEvents).toHaveLength(1);
    expect(brandAEvents[0].payload).toMatchObject({ type: 'payment.succeeded' });
    expect(brandBEvents[0].payload).toMatchObject({ type: 'refund.created' });
  });

  it('querying brandC returns no events even if A and B have events', async () => {
    await request(app.getHttpServer())
      .post('/webhooks/psp/stripe')
      .set('x-idempotency-key', 'k3')
      .set('x-brand-id', BRAND_A)
      .send({});

    await request(app.getHttpServer())
      .post('/webhooks/psp/stripe')
      .set('x-idempotency-key', 'k4')
      .set('x-brand-id', BRAND_B)
      .send({});

    const brandCEvents = await orm.em.fork().find(RawEvent, { brandId: 'brand-charlie' });

    expect(brandCEvents).toHaveLength(0);
  });

  it('each user can only see their own profile', async () => {
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email: 'alice@alpha.com', password: 'password1', brandId: BRAND_A });

    await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email: 'bob@beta.com', password: 'password2', brandId: BRAND_B });

    const { body: tokenA } = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'alice@alpha.com', password: 'password1' });

    const { body: tokenB } = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'bob@beta.com', password: 'password2' });

    const profileA = await request(app.getHttpServer())
      .get('/profile/me')
      .set('Authorization', `Bearer ${tokenA.accessToken as string}`);

    const profileB = await request(app.getHttpServer())
      .get('/profile/me')
      .set('Authorization', `Bearer ${tokenB.accessToken as string}`);

    expect(profileA.status).toBe(200);
    expect(profileA.body.email).toBe('alice@alpha.com');
    expect(profileA.body.brandId).toBe(BRAND_A);

    expect(profileB.status).toBe(200);
    expect(profileB.body.email).toBe('bob@beta.com');
    expect(profileB.body.brandId).toBe(BRAND_B);

    expect(profileA.body.email).not.toBe(profileB.body.email);
    expect(profileA.body.brandId).not.toBe(profileB.body.brandId);
  });

  it('unauthenticated request to /profile/me is rejected with 401', async () => {
    const res = await request(app.getHttpServer()).get('/profile/me');
    expect(res.status).toBe(401);
  });

  it('token with an unknown/expired session is rejected', async () => {
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email: 'eve@test.com', password: 'password1', brandId: 'brand-eve' });

    const { body } = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'eve@test.com', password: 'password1' });

    await orm.em.getConnection().execute('TRUNCATE TABLE sessions CASCADE');

    const res = await request(app.getHttpServer())
      .get('/profile/me')
      .set('Authorization', `Bearer ${body.accessToken as string}`);

    expect(res.status).toBe(401);
  });
});

