import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';

import type { SecurityContext } from '../../auth/types/security-context';
import { CatalogRepository } from '../../catalog/storefront/repositories/catalog.repository';
import {
  AR_PROVINCES,
  ENVIA_CARRIERS,
  parsePaymentSettings,
  parseShippingSettings,
} from './checkout-settings';
import { CheckoutSecretCipher } from './checkout-secret-cipher';
import {
  ConnectEnviaDto,
  ConnectMercadoPagoDto,
  UpdateCheckoutSettingsDto,
} from './dto';
import {
  MercadoPagoClient,
  MercadoPagoError,
  type MercadoPagoAccount,
} from './mercadopago.client';

/** Seller-side configuration of how the public catalog charges and ships. */
@Injectable()
export class CatalogCheckoutAdminService {
  constructor(
    private readonly catalogs: CatalogRepository,
    private readonly cipher: CheckoutSecretCipher,
    private readonly mercadoPago: MercadoPagoClient,
    private readonly config: ConfigService,
  ) {}

  async get(context: SecurityContext) {
    const catalog = await this.require(context);
    const apiPublic = (this.config.get<string>('API_PUBLIC_URL') ?? '').replace(
      /\/$/,
      '',
    );
    return {
      paymentSettings: parsePaymentSettings(catalog.payment_settings),
      shippingSettings: parseShippingSettings(catalog.shipping_settings),
      minOrderAmount: catalog.min_order_amount
        ? Number(catalog.min_order_amount)
        : null,
      mercadopago: {
        connected: Boolean(catalog.mp_access_token_enc),
        userId: catalog.mp_user_id,
        publicKey: catalog.mp_public_key,
        connectedAt: catalog.mp_connected_at,
        webhookUrl: apiPublic
          ? `${apiPublic}/storefront/${catalog.slug}/webhooks/mercadopago`
          : null,
      },
      envia: { connected: Boolean(catalog.envia_api_key_enc) },
      encryptionReady: this.cipher.isConfigured(),
      provinces: AR_PROVINCES,
      carriers: ENVIA_CARRIERS,
    };
  }

  async update(context: SecurityContext, input: UpdateCheckoutSettingsDto) {
    await this.require(context);
    const payments = parsePaymentSettings(input.paymentSettings);
    const shipping = parseShippingSettings(input.shippingSettings);
    if (
      payments.transfer.enabled &&
      !payments.transfer.alias &&
      !payments.transfer.cbu
    ) {
      throw new BadRequestException(
        'Para cobrar por transferencia cargá tu alias o CBU/CVU.',
      );
    }
    if (payments.transfer.cbu && payments.transfer.cbu.length !== 22) {
      throw new BadRequestException('El CBU/CVU debe tener 22 números.');
    }
    if (
      !shipping.pickup.enabled &&
      !shipping.local.enabled &&
      !shipping.national.enabled &&
      !shipping.envia.enabled
    ) {
      throw new BadRequestException(
        'Activá al menos una forma de entrega (retiro, envío local o envío nacional).',
      );
    }
    if (
      shipping.envia.enabled &&
      (!shipping.envia.origin.postalCode || !shipping.envia.origin.province)
    ) {
      throw new BadRequestException(
        'Para cotizar con Andreani/OCA/Correo cargá el código postal y la provincia de despacho.',
      );
    }
    await this.catalogs.updateCheckout(context.companyId, {
      payment_settings: payments as unknown as Prisma.InputJsonValue,
      shipping_settings: shipping as unknown as Prisma.InputJsonValue,
      min_order_amount:
        input.minOrderAmount && input.minOrderAmount > 0
          ? new Prisma.Decimal(input.minOrderAmount)
          : null,
    });
    return this.get(context);
  }

  async connectMercadoPago(
    context: SecurityContext,
    input: ConnectMercadoPagoDto,
  ) {
    await this.require(context);
    const token = input.accessToken.trim();
    let account: MercadoPagoAccount;
    try {
      account = await this.mercadoPago.getAccount(token);
    } catch (error) {
      throw new BadRequestException(
        error instanceof MercadoPagoError
          ? error.message
          : 'No pudimos validar las credenciales de Mercado Pago.',
      );
    }
    if (account.siteId && account.siteId !== 'MLA') {
      throw new BadRequestException(
        'La cuenta de Mercado Pago tiene que ser de Argentina.',
      );
    }
    const current = await this.require(context);
    const payments = parsePaymentSettings(current.payment_settings);
    payments.mercadopago.enabled = true;
    await this.catalogs.updateCheckout(context.companyId, {
      mp_access_token_enc: this.cipher.encrypt(token),
      mp_public_key: input.publicKey?.trim() || null,
      mp_user_id: account.id,
      mp_connected_at: new Date(),
      payment_settings: payments as unknown as Prisma.InputJsonValue,
    });
    return this.get(context);
  }

  async disconnectMercadoPago(context: SecurityContext) {
    const current = await this.require(context);
    const payments = parsePaymentSettings(current.payment_settings);
    payments.mercadopago.enabled = false;
    await this.catalogs.updateCheckout(context.companyId, {
      mp_access_token_enc: null,
      mp_public_key: null,
      mp_user_id: null,
      mp_connected_at: null,
      payment_settings: payments as unknown as Prisma.InputJsonValue,
    });
    return this.get(context);
  }

  async connectEnvia(context: SecurityContext, input: ConnectEnviaDto) {
    await this.require(context);
    await this.catalogs.updateCheckout(context.companyId, {
      envia_api_key_enc: this.cipher.encrypt(input.apiKey.trim()),
    });
    return this.get(context);
  }

  async disconnectEnvia(context: SecurityContext) {
    const current = await this.require(context);
    const shipping = parseShippingSettings(current.shipping_settings);
    shipping.envia.enabled = false;
    await this.catalogs.updateCheckout(context.companyId, {
      envia_api_key_enc: null,
      shipping_settings: shipping as unknown as Prisma.InputJsonValue,
    });
    return this.get(context);
  }

  private async require(context: SecurityContext) {
    const catalog = await this.catalogs.findCheckout(context.companyId);
    if (!catalog) {
      throw new NotFoundException(
        'Primero configurá y guardá tu catálogo público.',
      );
    }
    return catalog;
  }
}
