import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ConfigModule, ConfigType } from '@nestjs/config';
import { MikroOrmModule, MikroOrmMiddleware } from '@mikro-orm/nestjs';
import { PostgreSqlDriver } from '@mikro-orm/postgresql';
import { AuthModule } from './auth/auth.module';
import { ProfileModule } from './profile/profile.module';
import { WebhooksModule } from './webhooks/webhooks.module';
import { User } from './entities/user.entity';
import { Session } from './entities/session.entity';
import { RawEvent } from './entities/raw-event.entity';
import { IdempotencyKey } from './entities/idempotency-key.entity';
import { databaseConfig, jwtConfig } from './common/configs';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [databaseConfig, jwtConfig] }),
    MikroOrmModule.forRootAsync({
      driver: PostgreSqlDriver,
      inject: [databaseConfig.KEY],
      useFactory: (config: ConfigType<typeof databaseConfig>) => ({
        driver: PostgreSqlDriver,
        clientUrl: config.url,
        entities: [User, Session, RawEvent, IdempotencyKey],
        debug: config.logging,
        schemaGenerator: { disableForeignKeys: false },
      }),
    }),
    AuthModule,
    ProfileModule,
    WebhooksModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(MikroOrmMiddleware).forRoutes('*');
  }
}
