import 'dotenv/config';
import { defineConfig } from '@mikro-orm/postgresql';
import { Migrator } from '@mikro-orm/migrations';
import { User } from '../../entities/user.entity';
import { Session } from '../../entities/session.entity';
import { RawEvent } from '../../entities/raw-event.entity';
import { IdempotencyKey } from '../../entities/idempotency-key.entity';

export default defineConfig({
    clientUrl: process.env.DATABASE_URL,
    entities: [User, Session, RawEvent, IdempotencyKey],
    debug: false,
    extensions: [Migrator],
    migrations: {
        path: './migrations',
        pathTs: './migrations',
        glob: '!(*.d).{js,ts}',
    },
});
