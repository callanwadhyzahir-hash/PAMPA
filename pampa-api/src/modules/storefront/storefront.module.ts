import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { CatalogModule } from '../catalog/storefront/catalog.module';
import { CatalogCheckoutAdminController } from './checkout/catalog-checkout-admin.controller';
import { CatalogCheckoutAdminService } from './checkout/catalog-checkout-admin.service';
import { CatalogOrderNotifier } from './checkout/catalog-order-notifier.service';
import { CheckoutSecretCipher } from './checkout/checkout-secret-cipher';
import { EnviaClient } from './checkout/envia.client';
import { MercadoPagoClient } from './checkout/mercadopago.client';
import { StorefrontCheckoutService } from './checkout/storefront-checkout.service';
import { StorefrontDevicesService } from './devices/storefront-devices.service';
import { StorefrontRepository } from './repositories/storefront.repository';
import { StorefrontController } from './storefront.controller';
import { StorefrontService } from './storefront.service';

@Module({
  imports: [AuthModule, CatalogModule],
  controllers: [StorefrontController, CatalogCheckoutAdminController],
  providers: [
    StorefrontService,
    StorefrontRepository,
    StorefrontCheckoutService,
    StorefrontDevicesService,
    CatalogCheckoutAdminService,
    CatalogOrderNotifier,
    CheckoutSecretCipher,
    MercadoPagoClient,
    EnviaClient,
  ],
  exports: [
    StorefrontCheckoutService,
    StorefrontDevicesService,
    CatalogOrderNotifier,
    CheckoutSecretCipher,
    MercadoPagoClient,
    EnviaClient,
  ],
})
export class StorefrontModule {}
