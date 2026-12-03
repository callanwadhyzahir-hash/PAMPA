import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto';

import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;

/**
 * AES-256-GCM at-rest encryption for sellers' own payment/shipping
 * credentials (Mercado Pago access token, Envia API key). Same scheme as
 * MercadoLibreTokenCipher, separate key (PAYMENTS_ENCRYPTION_KEY) so a leak
 * or rotation of one integration never touches the other. Resolved lazily:
 * the API boots without the key and only connecting/using a provider fails,
 * with a clear message.
 */
@Injectable()
export class CheckoutSecretCipher {
  private key: Buffer | null = null;

  constructor(private readonly config: ConfigService) {}

  isConfigured() {
    const raw = this.config.get<string>('PAYMENTS_ENCRYPTION_KEY');
    return Boolean(raw && raw.length >= 32);
  }

  encrypt(plaintext: string): string {
    const iv = randomBytes(IV_LENGTH);
    const cipher = createCipheriv(ALGORITHM, this.resolveKey(), iv);
    const encrypted = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString(
      'base64',
    );
  }

  decrypt(payload: string): string {
    const raw = Buffer.from(payload, 'base64');
    const iv = raw.subarray(0, IV_LENGTH);
    const authTag = raw.subarray(IV_LENGTH, IV_LENGTH + AUTH_TAG_LENGTH);
    const encrypted = raw.subarray(IV_LENGTH + AUTH_TAG_LENGTH);
    const decipher = createDecipheriv(ALGORITHM, this.resolveKey(), iv);
    decipher.setAuthTag(authTag);
    return Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]).toString('utf8');
  }

  private resolveKey() {
    if (this.key) return this.key;
    const raw = this.config.get<string>('PAYMENTS_ENCRYPTION_KEY');
    if (!raw || raw.length < 32) {
      throw new ServiceUnavailableException(
        'Los cobros online todavía no están habilitados en este servidor (falta PAYMENTS_ENCRYPTION_KEY).',
      );
    }
    this.key = createHash('sha256').update(raw).digest();
    return this.key;
  }
}
