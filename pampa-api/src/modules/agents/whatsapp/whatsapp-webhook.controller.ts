import {
  Controller,
  Get,
  Headers,
  HttpCode,
  Post,
  Query,
  Req,
  Res,
  type RawBodyRequest,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Request, Response } from 'express';

import { Public } from '../../auth/decorators/public.decorator';
import {
  WhatsappWebhookService,
  type WhatsappWebhookPayload,
} from './whatsapp-webhook.service';

/**
 * Meta WhatsApp Cloud API webhook. Public (Meta has no PAMPA session):
 * GET is the subscription handshake (verify token), POST requires a valid
 * X-Hub-Signature-256 made with the app secret. POST answers 200 right
 * away and handles the messages afterwards, so Meta never retries because
 * the model was slow.
 */
@ApiExcludeController()
@Public()
@Controller('webhooks/whatsapp')
export class WhatsappWebhookController {
  constructor(private readonly service: WhatsappWebhookService) {}

  @Get()
  verify(
    @Query('hub.mode') mode: string | undefined,
    @Query('hub.verify_token') token: string | undefined,
    @Query('hub.challenge') challenge: string | undefined,
    @Res() response: Response,
  ) {
    if (this.service.verifySubscription(mode, token) && challenge) {
      // Raw text: Meta compares the body byte-for-byte with the challenge.
      response.status(200).type('text/plain').send(challenge);
      return;
    }
    response.status(403).send();
  }

  @Post()
  @HttpCode(200)
  async receive(
    @Req() request: RawBodyRequest<Request>,
    @Headers('x-hub-signature-256') signature: string | undefined,
    @Res() response: Response,
  ) {
    if (!(await this.service.isValidSignature(request.rawBody, signature))) {
      response.status(401).send();
      return;
    }
    response.status(200).send();
    void this.service.process(request.body as WhatsappWebhookPayload);
  }
}
