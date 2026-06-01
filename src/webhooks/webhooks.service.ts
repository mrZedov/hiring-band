import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@mikro-orm/nestjs';
import { EntityManager, EntityRepository } from '@mikro-orm/core';
import { RawEvent, EventType } from '../entities/raw-event.entity';
import { IdempotencyKey } from '../entities/idempotency-key.entity';

export interface WebhookResult {
  status: number;
  body: Record<string, unknown>;
  isDuplicate: boolean;
}

@Injectable()
export class WebhooksService {
  constructor(
    @InjectRepository(RawEvent)
    private readonly rawEvents: EntityRepository<RawEvent>,
    @InjectRepository(IdempotencyKey)
    private readonly idempotencyKeys: EntityRepository<IdempotencyKey>,
    private readonly em: EntityManager,
  ) { }

  async handleCallback(
    eventType: EventType,
    provider: string,
    brandId: string,
    idempotencyKey: string,
    payload: Record<string, unknown>,
  ): Promise<WebhookResult> {
    const existing = await this.idempotencyKeys.findOne({
      key: idempotencyKey,
      brandId,
      provider,
      eventType,
    });

    if (existing) {
      return { status: existing.responseStatus, body: existing.responseBody, isDuplicate: true };
    }

    const responseBody: Record<string, unknown> = { received: true, provider, eventType };
    const responseStatus = 201;

    await this.em.transactional(async (em) => {
      const rawEvent = em.create(RawEvent, { brandId, eventType, provider, payload });
      const idemKey = em.create(IdempotencyKey, {
        key: idempotencyKey,
        brandId,
        provider,
        eventType,
        rawEventId: rawEvent.id,
        responseStatus,
        responseBody,
      });
      em.persist(rawEvent);
      em.persist(idemKey);
    });

    return { status: responseStatus, body: responseBody, isDuplicate: false };
  }
}
