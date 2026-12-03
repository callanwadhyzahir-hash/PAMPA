import { Type } from 'class-transformer';
import {
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
} from 'class-validator';

export class UpdateCheckoutSettingsDto {
  /** Sanitized server-side by parsePaymentSettings — unknown keys are dropped. */
  @IsObject()
  paymentSettings!: Record<string, unknown>;

  /** Sanitized server-side by parseShippingSettings. */
  @IsObject()
  shippingSettings!: Record<string, unknown>;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1_000_000_000)
  minOrderAmount?: number | null;
}

export class ConnectMercadoPagoDto {
  @IsString()
  @Length(20, 200)
  @Matches(/^(APP_USR|TEST)-[A-Za-z0-9-]+$/, {
    message:
      'El Access Token de Mercado Pago empieza con APP_USR- (producción) o TEST- (pruebas).',
  })
  accessToken!: string;

  @IsOptional()
  @IsString()
  @Length(10, 100)
  publicKey?: string;
}

export class ConnectEnviaDto {
  @IsString()
  @Length(20, 300)
  @Matches(/^[A-Za-z0-9._-]+$/, {
    message: 'La API key de Envia no es válida.',
  })
  apiKey!: string;
}
