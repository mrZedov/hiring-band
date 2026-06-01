import { Entity, PrimaryKey, Property, Index, OptionalProps } from '@mikro-orm/core';
import { v4 as uuidv4 } from 'uuid';

@Entity({ tableName: 'sessions' })
export class Session {
  [OptionalProps]?: 'id' | 'createdAt';

  @PrimaryKey({ type: 'uuid' })
  id: string = uuidv4();

  @Index()
  @Property({ type: 'uuid' })
  userId!: string;

  @Property({ length: 36, unique: true })
  jti!: string;

  @Property()
  expiresAt!: Date;

  @Property({ onCreate: () => new Date() })
  createdAt: Date = new Date();
}
