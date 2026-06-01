import { Migration } from '@mikro-orm/migrations';

export class Migration20260601115828 extends Migration {

  override async up(): Promise<void> {
    this.addSql(`create table "idempotency_keys" ("id" uuid not null, "key" varchar(255) not null, "brand_id" varchar(100) not null, "provider" varchar(100) not null, "event_type" varchar(10) not null, "raw_event_id" uuid null, "response_status" int not null, "response_body" jsonb not null, "created_at" timestamptz not null, constraint "idempotency_keys_pkey" primary key ("id"));`);
    this.addSql(`alter table "idempotency_keys" add constraint "idempotency_keys_key_brand_id_provider_event_type_unique" unique ("key", "brand_id", "provider", "event_type");`);

    this.addSql(`create table "raw_events" ("id" uuid not null, "brand_id" varchar(100) not null, "event_type" varchar(10) not null, "provider" varchar(100) not null, "payload" jsonb not null, "created_at" timestamptz not null, constraint "raw_events_pkey" primary key ("id"));`);
    this.addSql(`create index "raw_events_brand_id_index" on "raw_events" ("brand_id");`);
    this.addSql(`create index "raw_events_provider_index" on "raw_events" ("provider");`);

    this.addSql(`create table "sessions" ("id" uuid not null, "user_id" uuid not null, "jti" varchar(36) not null, "expires_at" timestamptz not null, "created_at" timestamptz not null, constraint "sessions_pkey" primary key ("id"));`);
    this.addSql(`create index "sessions_user_id_index" on "sessions" ("user_id");`);
    this.addSql(`alter table "sessions" add constraint "sessions_jti_unique" unique ("jti");`);

    this.addSql(`create table "users" ("id" uuid not null, "email" varchar(255) not null, "password_hash" varchar(72) not null, "brand_id" varchar(100) not null, "created_at" timestamptz not null, constraint "users_pkey" primary key ("id"));`);
    this.addSql(`alter table "users" add constraint "users_email_unique" unique ("email");`);
    this.addSql(`create index "users_brand_id_index" on "users" ("brand_id");`);
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "idempotency_keys" cascade;`);

    this.addSql(`drop table if exists "raw_events" cascade;`);

    this.addSql(`drop table if exists "sessions" cascade;`);

    this.addSql(`drop table if exists "users" cascade;`);
  }

}
