import { Injectable, Logger } from '@nestjs/common';

import type { CarrierQuote } from './shipping-calculator';
import type { EnviaCarrier, ShippingSettings } from './checkout-settings';

const TIMEOUT_MS = 8_000;

export const ENVIA_CARRIER_LABELS: Record<EnviaCarrier, string> = {
  andreani: 'Andreani',
  oca: 'OCA',
  correoArgentino: 'Correo Argentino',
};

export interface EnviaAddress {
  name: string;
  phone: string;
  email?: string;
  street: string;
  number: string;
  city: string;
  province: string;
  postalCode: string;
}

export interface EnviaLabel {
  trackingNumber: string | null;
  trackingUrl: string | null;
  labelUrl: string | null;
  carrier: string;
  service: string;
}

export class EnviaError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = 'EnviaError';
  }
}

/**
 * Envia.com multi-carrier shipping API (Andreani, OCA, Correo Argentino) on
 * the seller's own Envia account. Quotes are best-effort: any failure yields
 * no carrier options so checkout falls back to the seller's own rate table,
 * it never blocks a sale.
 */
@Injectable()
export class EnviaClient {
  private readonly logger = new Logger(EnviaClient.name);

  async quote(
    apiKey: string,
    settings: ShippingSettings['envia'],
    destination: { postalCode: string; province: string; city?: string },
    units: number,
    declaredValue: number,
  ): Promise<CarrierQuote[]> {
    const origin = settings.origin;
    if (!origin.postalCode || !origin.province) return [];
    const results = await Promise.allSettled(
      settings.carriers.map((carrier) =>
        this.request<{ data?: Array<Record<string, unknown>> }>(
          apiKey,
          settings.sandbox,
          '/ship/rate/',
          {
            origin: this.address({
              name: origin.name ?? 'Remitente',
              phone: origin.phone ?? '',
              street: origin.street ?? '',
              number: origin.number ?? '',
              city: origin.city ?? '',
              province: origin.province!,
              postalCode: origin.postalCode!,
            }),
            destination: this.address({
              name: 'Destinatario',
              phone: '',
              street: '',
              number: '',
              city: destination.city ?? '',
              province: destination.province,
              postalCode: destination.postalCode,
            }),
            packages: [this.package(settings, units, declaredValue)],
            shipment: { carrier, type: 1 },
          },
        ).then((body) => ({ carrier, body })),
      ),
    );
    const quotes: CarrierQuote[] = [];
    for (const result of results) {
      if (result.status !== 'fulfilled') continue;
      const { carrier, body } = result.value;
      for (const rate of body.data ?? []) {
        const price = Number(rate.totalPrice ?? rate.total_price);
        const service =
          typeof rate.service === 'string' ? rate.service : 'standard';
        if (!Number.isFinite(price) || price <= 0) continue;
        quotes.push({
          carrier,
          carrierLabel: ENVIA_CARRIER_LABELS[carrier],
          service,
          serviceLabel:
            typeof rate.serviceDescription === 'string'
              ? rate.serviceDescription
              : service,
          price,
          eta:
            typeof rate.deliveryEstimate === 'string'
              ? rate.deliveryEstimate
              : null,
        });
      }
    }
    return quotes;
  }

  async generateLabel(
    apiKey: string,
    settings: ShippingSettings['envia'],
    carrier: string,
    service: string,
    destination: EnviaAddress,
    units: number,
    declaredValue: number,
  ): Promise<EnviaLabel> {
    const origin = settings.origin;
    if (
      !origin.postalCode ||
      !origin.province ||
      !origin.street ||
      !origin.city
    ) {
      throw new EnviaError(
        'Completá la dirección de despacho (calle, ciudad, provincia y código postal) en la configuración de envíos.',
        400,
      );
    }
    const body = await this.request<{ data?: Array<Record<string, unknown>> }>(
      apiKey,
      settings.sandbox,
      '/ship/generate/',
      {
        origin: this.address({
          name: origin.name ?? 'Remitente',
          phone: origin.phone ?? '',
          street: origin.street,
          number: origin.number ?? 'S/N',
          city: origin.city,
          province: origin.province,
          postalCode: origin.postalCode,
        }),
        destination: this.address(destination),
        packages: [this.package(settings, units, declaredValue)],
        shipment: { carrier, service, type: 1 },
        settings: { printFormat: 'PDF', printSize: 'STOCK_4X6' },
      },
    );
    const label = body.data?.[0];
    if (!label) {
      throw new EnviaError('Envia no devolvió la etiqueta.', 502);
    }
    const pick = (key: string) =>
      typeof label[key] === 'string' ? label[key] : null;
    return {
      trackingNumber: pick('trackingNumber'),
      trackingUrl: pick('trackUrl'),
      labelUrl: pick('label'),
      carrier,
      service,
    };
  }

  private address(input: EnviaAddress) {
    return {
      name: input.name,
      phone: input.phone,
      email: input.email,
      street: input.street,
      number: input.number,
      city: input.city,
      state: input.province,
      country: 'AR',
      postalCode: input.postalCode,
    };
  }

  private package(
    settings: ShippingSettings['envia'],
    units: number,
    declaredValue: number,
  ) {
    return {
      content: 'Productos',
      amount: 1,
      type: 'box',
      weight: Math.max(
        0.1,
        Math.round(units * settings.itemWeightKg * 100) / 100,
      ),
      weightUnit: 'KG',
      lengthUnit: 'CM',
      insurance: 0,
      declaredValue: Math.round(declaredValue),
      dimensions: {
        length: settings.packageLengthCm,
        width: settings.packageWidthCm,
        height: settings.packageHeightCm,
      },
    };
  }

  private async request<T>(
    apiKey: string,
    sandbox: boolean,
    path: string,
    body: unknown,
  ): Promise<T> {
    const base = sandbox
      ? 'https://api-test.envia.com'
      : 'https://api.envia.com';
    let response: Response;
    try {
      response = await fetch(`${base}${path}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new EnviaError('No pudimos comunicarnos con Envia.', 503);
    }
    if (!response.ok) {
      const text = await response.text().catch(() => '');
      this.logger.warn(
        `Envia ${path} -> ${response.status}: ${text.slice(0, 300)}`,
      );
      throw new EnviaError(
        response.status === 401
          ? 'La API key de Envia no es válida.'
          : 'Envia rechazó la operación.',
        response.status,
      );
    }
    return (await response.json()) as T;
  }
}
