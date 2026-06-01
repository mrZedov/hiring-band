import { Entity, PrimaryKey, Property, Index, OptionalProps } from '@mikro-orm/core';
import { v4 as uuidv4 } from 'uuid';

export type EventType = 'psp' | 'gsp';

@Entity({ tableName: 'raw_events' })
export class RawEvent {
  [OptionalProps]?: 'id' | 'createdAt';

  @PrimaryKey({ type: 'uuid' })
  id: string = uuidv4();

  @Index()
  @Property({ length: 100 })
  brandId!: string;

  @Property({ length: 10 })
  eventType!: EventType;

  @Index()
  @Property({ length: 100 })
  provider!: string;

  @Property({ type: 'jsonb' })
  payload!: Record<string, unknown>;

  @Property({ onCreate: () => new Date() })
  createdAt: Date = new Date();
}
