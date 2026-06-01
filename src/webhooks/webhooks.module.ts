import { Module } from '@nestjs/common';
import { MikroOrmModule } from '@mikro-orm/nestjs';
import { WebhooksController } from './webhooks.controller';
import { WebhooksService } from './webhooks.service';
import { RawEvent } from '../entities/raw-event.entity';
import { IdempotencyKey } from '../entities/idempotency-key.entity';

@Module({
  imports: [MikroOrmModule.forFeature([RawEvent, IdempotencyKey])],
  controllers: [WebhooksController],
  providers: [WebhooksService],
})
export class WebhooksModule { }
