import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { IsArray, IsNotEmpty, IsObject, IsString, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { WebhooksService, WebhookResult } from './webhooks.service';

class PspPayloadDto {
    @IsString()
    @IsNotEmpty()
    type!: string;

    @IsObject()
    data!: Record<string, unknown>;
}

class GspNotificationItem {
    @IsObject()
    NotificationRequestItem!: Record<string, unknown>;
}

class GspPayloadDto {
    @IsString()
    @IsNotEmpty()
    live!: string;

    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => GspNotificationItem)
    notificationItems!: GspNotificationItem[];
}

function assertWebhookResultShape(result: WebhookResult): void {
    expect(typeof result.status).toBe('number');
    expect(typeof result.isDuplicate).toBe('boolean');
    expect(typeof result.body).toBe('object');
    expect(result.body).not.toBeNull();
    expect(typeof result.body['received']).toBe('boolean');
    expect(typeof result.body['provider']).toBe('string');
    expect(typeof result.body['eventType']).toBe('string');
}

describe('PSP payload schema (Stripe-style)', () => {
    it('accepts a canonical payment_intent.succeeded payload', async () => {
        const payload = plainToInstance(PspPayloadDto, {
            type: 'payment_intent.succeeded',
            data: {
                object: { id: 'pi_abc123', amount: 5000, currency: 'usd' },
            },
        });

        const errors = await validate(payload);
        expect(errors).toHaveLength(0);
    });

    it('accepts a charge.refunded payload', async () => {
        const payload = plainToInstance(PspPayloadDto, {
            type: 'charge.refunded',
            data: { object: { id: 'ch_xyz', amount_refunded: 1000 } },
        });

        const errors = await validate(payload);
        expect(errors).toHaveLength(0);
    });

    it('rejects payload missing type', async () => {
        const payload = plainToInstance(PspPayloadDto, {
            data: { object: { id: 'pi_abc123' } },
        });

        const errors = await validate(payload);
        expect(errors.some((e) => e.property === 'type')).toBe(true);
    });

    it('rejects payload with empty type string', async () => {
        const payload = plainToInstance(PspPayloadDto, {
            type: '',
            data: { object: {} },
        });

        const errors = await validate(payload);
        expect(errors.some((e) => e.property === 'type')).toBe(true);
    });

    it('rejects payload missing data', async () => {
        const payload = plainToInstance(PspPayloadDto, { type: 'payment_intent.succeeded' });

        const errors = await validate(payload);
        expect(errors.some((e) => e.property === 'data')).toBe(true);
    });
});

describe('GSP payload schema (Adyen-style)', () => {
    it('accepts a canonical AUTHORISATION notification payload', async () => {
        const payload = plainToInstance(GspPayloadDto, {
            live: 'false',
            notificationItems: [
                {
                    NotificationRequestItem: {
                        eventCode: 'AUTHORISATION',
                        success: 'true',
                        pspReference: '9914694369098602',
                    },
                },
            ],
        });

        const errors = await validate(payload, { whitelist: true });
        expect(errors).toHaveLength(0);
    });

    it('accepts a REFUND notification payload', async () => {
        const payload = plainToInstance(GspPayloadDto, {
            live: 'true',
            notificationItems: [
                {
                    NotificationRequestItem: {
                        eventCode: 'REFUND',
                        success: 'true',
                        pspReference: '1234567890123456',
                        originalReference: '9914694369098602',
                    },
                },
            ],
        });

        const errors = await validate(payload, { whitelist: true });
        expect(errors).toHaveLength(0);
    });

    it('rejects payload missing live field', async () => {
        const payload = plainToInstance(GspPayloadDto, {
            notificationItems: [{ NotificationRequestItem: { eventCode: 'AUTHORISATION' } }],
        });

        const errors = await validate(payload);
        expect(errors.some((e) => e.property === 'live')).toBe(true);
    });

    it('rejects payload with non-array notificationItems', async () => {
        const payload = plainToInstance(GspPayloadDto, {
            live: 'false',
            notificationItems: 'not-an-array',
        });

        const errors = await validate(payload);
        expect(errors.some((e) => e.property === 'notificationItems')).toBe(true);
    });
});

describe('WebhookResult response contract', () => {
    let service: WebhooksService;

    const makeRepo = () => ({ findOne: jest.fn(), create: jest.fn() });
    const makeEm = () => ({
        transactional: jest.fn(async (cb: (em: unknown) => Promise<void>) => {
            let seq = 0;
            const innerEm = {
                create: jest.fn().mockImplementation(() => ({ id: `mock-id-${++seq}` })),
                persist: jest.fn(),
            };
            await cb(innerEm);
        }),
    });

    beforeEach(() => {
        const rawEventsRepo = makeRepo();
        const idempotencyRepo = makeRepo();
        const em = makeEm();

        idempotencyRepo.findOne.mockResolvedValue(null);
        rawEventsRepo.create.mockReturnValue({ id: 'raw-id' });
        idempotencyRepo.create.mockReturnValue({ id: 'idem-id' });

        service = new WebhooksService(
            rawEventsRepo as never,
            idempotencyRepo as never,
            em as never,
        );
    });

    it('new event response has required fields with correct types', async () => {
        const result = await service.handleCallback(
            'psp',
            'stripe',
            'brand-a',
            'key-001',
            { type: 'payment_intent.succeeded', data: {} },
        );

        assertWebhookResultShape(result);
        expect(result.status).toBe(201);
        expect(result.isDuplicate).toBe(false);
        expect(result.body['eventType']).toBe('psp');
        expect(result.body['provider']).toBe('stripe');
    });

    it('duplicate event response preserves original status and body', async () => {
        const cachedBody = { received: true, provider: 'stripe', eventType: 'psp' };
        const idempotencyRepo = makeRepo();
        idempotencyRepo.findOne.mockResolvedValue({
            responseStatus: 201,
            responseBody: cachedBody,
        });

        const em = makeEm();
        service = new WebhooksService(
            makeRepo() as never,
            idempotencyRepo as never,
            em as never,
        );

        const result = await service.handleCallback(
            'psp',
            'stripe',
            'brand-a',
            'key-001',
            { type: 'payment_intent.succeeded', data: {} },
        );

        assertWebhookResultShape(result);
        expect(result.isDuplicate).toBe(true);
        expect(result.status).toBe(201);
        expect(result.body).toEqual(cachedBody);
    });
});
