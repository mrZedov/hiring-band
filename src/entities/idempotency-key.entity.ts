import { Entity, PrimaryKey, Property, Unique, OptionalProps } from '@mikro-orm/core';
import { v4 as uuidv4 } from 'uuid';

@Entity({ tableName: 'idempotency_keys' })
@Unique({ properties: ['key', 'brandId', 'provider', 'eventType'] })
export class IdempotencyKey {
  [OptionalProps]?: 'id' | 'rawEventId' | 'createdAt';

  @PrimaryKey({ type: 'uuid' })
  id: string = uuidv4();

  @Property({ length: 255 })
  key!: string;

  @Property({ length: 100 })
  brandId!: string;

  @Property({ length: 100 })
  provider!: string;

  @Property({ length: 10 })
  eventType!: string;

  @Property({ type: 'uuid', nullable: true })
  rawEventId: string | null = null;

  @Property()
  responseStatus!: number;

  @Property({ type: 'jsonb' })
  responseBody!: Record<string, unknown>;

  @Property({ onCreate: () => new Date() })
  createdAt: Date = new Date();
}
