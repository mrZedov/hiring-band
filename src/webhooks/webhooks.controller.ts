import { BadRequestException, Body, Controller, Headers, Param, Post, Res } from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { WebhooksService } from './webhooks.service';

@ApiTags('webhooks')
@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly webhooks: WebhooksService) { }

  @Post('psp/:provider')
  @ApiOperation({ summary: 'PSP callback endpoint' })
  @ApiParam({ name: 'provider', example: 'stripe' })
  @ApiHeader({ name: 'x-idempotency-key', required: true, description: 'Unique event identifier from the PSP' })
  @ApiHeader({ name: 'x-brand-id', required: true, description: 'Tenant identifier' })
  async pspCallback(
    @Param('provider') provider: string,
    @Headers('x-idempotency-key') idempotencyKey: string,
    @Headers('x-brand-id') brandId: string,
    @Body() payload: Record<string, unknown>,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.validateWebhookHeaders(idempotencyKey, brandId);
    const result = await this.webhooks.handleCallback('psp', provider, brandId, idempotencyKey, payload);
    res.status(result.status);
    return result.body;
  }

  @Post('gsp/:provider')
  @ApiOperation({ summary: 'GSP callback endpoint' })
  @ApiParam({ name: 'provider', example: 'adyen' })
  @ApiHeader({ name: 'x-idempotency-key', required: true, description: 'Unique event identifier from the GSP' })
  @ApiHeader({ name: 'x-brand-id', required: true, description: 'Tenant identifier' })
  async gspCallback(
    @Param('provider') provider: string,
    @Headers('x-idempotency-key') idempotencyKey: string,
    @Headers('x-brand-id') brandId: string,
    @Body() payload: Record<string, unknown>,
    @Res({ passthrough: true }) res: Response,
  ) {
    this.validateWebhookHeaders(idempotencyKey, brandId);
    const result = await this.webhooks.handleCallback('gsp', provider, brandId, idempotencyKey, payload);
    res.status(result.status);
    return result.body;
  }

  private validateWebhookHeaders(idempotencyKey: string, brandId: string): void {
    if (!idempotencyKey?.trim()) {
      throw new BadRequestException('x-idempotency-key header is required');
    }
    if (!brandId?.trim()) {
      throw new BadRequestException('x-brand-id header is required');
    }
  }
}
