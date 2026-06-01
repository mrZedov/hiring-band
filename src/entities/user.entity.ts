import { Entity, PrimaryKey, Property, Index, OptionalProps } from '@mikro-orm/core';
import { v4 as uuidv4 } from 'uuid';

@Entity({ tableName: 'users' })
export class User {
  [OptionalProps]?: 'id' | 'createdAt';

  @PrimaryKey({ type: 'uuid' })
  id: string = uuidv4();

  @Property({ length: 255, unique: true })
  email!: string;

  @Property({ length: 72 })
  passwordHash!: string;

  @Index()
  @Property({ length: 100 })
  brandId!: string;

  @Property({ onCreate: () => new Date() })
  createdAt: Date = new Date();
}
