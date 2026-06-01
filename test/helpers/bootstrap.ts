import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { MikroORM } from '@mikro-orm/core';
import { AppModule } from '../../src/app.module';
import { HttpExceptionFilter } from '../../src/common/filters/http-exception.filter';
import { LoggingInterceptor } from '../../src/common/interceptors/logging.interceptor';

export interface TestApp {
  app: INestApplication;
  orm: MikroORM;
}

export async function bootstrapTestApp(): Promise<TestApp> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app = moduleRef.createNestApplication();
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(new LoggingInterceptor());
  await app.init();

  const orm = app.get(MikroORM);
  await orm.schema.refreshDatabase();

  return { app, orm };
}

export async function clearDatabase(orm: MikroORM): Promise<void> {
  const tables = await orm.em.getConnection().execute<{ tablename: string }[]>(
    `SELECT tablename FROM pg_tables WHERE schemaname = 'public'`,
  );
  const names = tables.map((t: { tablename: string }) => `"${t.tablename}"`).join(', ');
  if (names) {
    await orm.em.getConnection().execute(`TRUNCATE TABLE ${names} RESTART IDENTITY CASCADE`);
  }
}
