import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';

import { Public } from '../auth/decorators/public.decorator';
import { ShippingQuoteDto } from './dto/shipping-quote.dto';
import { StorefrontProductQueryDto } from './dto/storefront-product-query.dto';
import { SubmitOrderDto } from './dto/submit-order.dto';
import { StorefrontService } from './storefront.service';
import { StorefrontTradeInService } from './trade-in/storefront-trade-in.service';
import { TradeInAnswersDto, TradeInRequestDto } from './trade-in/trade-in.dto';

@ApiTags('Public Storefront')
@Public()
@Controller('storefront/:slug')
export class StorefrontController {
  constructor(
    private readonly service: StorefrontService,
    private readonly tradeIn: StorefrontTradeInService,
  ) {}

  @Get()
  getCatalog(@Param('slug') slug: string) {
    return this.service.getCatalog(slug);
  }

  @Get('categories')
  listCategories(@Param('slug') slug: string) {
    return this.service.listCategories(slug);
  }

  @Get('products')
  listProducts(
    @Param('slug') slug: string,
    @Query() query: StorefrontProductQueryDto,
  ) {
    return this.service.listProducts(slug, query);
  }

  @Get('devices')
  listDevices(@Param('slug') slug: string) {
    return this.service.listDevices(slug);
  }

  @Get('devices/:listingId')
  getDevice(
    @Param('slug') slug: string,
    @Param('listingId') listingId: string,
  ) {
    return this.service.getDevice(slug, listingId);
  }

  @Get('products/:productId')
  getProduct(
    @Param('slug') slug: string,
    @Param('productId', ParseUUIDPipe) productId: string,
  ) {
    return this.service.getProduct(slug, productId);
  }

  @Post('orders')
  submitOrder(
    @Param('slug') slug: string,
    @Body() input: SubmitOrderDto,
    @Req() request: Request,
  ) {
    return this.service.submitOrder(slug, input, this.clientIp(request));
  }

  @Get('trade-in')
  tradeInConfig(@Param('slug') slug: string) {
    return this.tradeIn.publicConfig(slug);
  }

  @Post('trade-in/quote')
  @HttpCode(200)
  quoteTradeIn(
    @Param('slug') slug: string,
    @Body() input: TradeInAnswersDto,
    @Req() request: Request,
  ) {
    return this.tradeIn.quote(slug, input, this.clientIp(request));
  }

  @Post('trade-in/requests')
  submitTradeIn(
    @Param('slug') slug: string,
    @Body() input: TradeInRequestDto,
    @Req() request: Request,
  ) {
    return this.tradeIn.submit(slug, input, this.clientIp(request));
  }

  @Post('shipping/quote')
  @HttpCode(200)
  quoteShipping(
    @Param('slug') slug: string,
    @Body() input: ShippingQuoteDto,
    @Req() request: Request,
  ) {
    return this.service.quoteShipping(slug, input, this.clientIp(request));
  }

  @Get('orders/:token')
  getOrder(@Param('slug') slug: string, @Param('token') token: string) {
    return this.service.getOrder(slug, token);
  }

  @Post('orders/:token/pay')
  @HttpCode(200)
  retryPayment(@Param('slug') slug: string, @Param('token') token: string) {
    return this.service.retryPayment(slug, token);
  }

  /**
   * Mercado Pago webhook (and legacy IPN). Always answers 200 so MP stops
   * retrying; the payment is re-read from MP with the seller's token, never
   * trusted from this payload.
   */
  @Post('webhooks/mercadopago')
  @HttpCode(200)
  mercadoPagoWebhook(
    @Param('slug') slug: string,
    @Body()
    body: { type?: string; topic?: string; data?: { id?: string | number } },
    @Query() query: Record<string, string | undefined>,
  ) {
    const topic = body?.type ?? body?.topic ?? query.type ?? query.topic;
    if (topic && topic !== 'payment') return { received: true };
    const paymentId = String(
      body?.data?.id ?? query['data.id'] ?? query.id ?? '',
    );
    return this.service.mercadoPagoNotification(slug, paymentId);
  }

  private clientIp(request: Request): string {
    return request.ip ?? request.socket.remoteAddress ?? 'unknown';
  }
}
