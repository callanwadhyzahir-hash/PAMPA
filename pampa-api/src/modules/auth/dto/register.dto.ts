import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDefined,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

import {
  APPLE_ACTIVITIES,
  BUSINESS_VERTICALS,
  PRICE_CURRENCIES,
  SALES_CHANNELS,
  isPhoneVertical,
  type AppleBusinessProfile,
  type BusinessVertical,
} from '../../core/companies/business-profile';
import { ACCEPTED_TERMS_VERSIONS } from '../legal/terms-version';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/**
 * Onboarding answers. Android shops are not asked about activity or sales
 * channel (they always repair and sell retail), so both are optional and
 * completed server side by normalizeBusinessProfile().
 */
export class AppleBusinessProfileDto implements Partial<AppleBusinessProfile> {
  @IsOptional()
  @IsIn(APPLE_ACTIVITIES, { message: 'Indicá a qué se dedica tu negocio.' })
  activity?: AppleBusinessProfile['activity'];

  @IsOptional()
  @IsIn(SALES_CHANNELS, { message: 'Indicá si vendés mayorista o minorista.' })
  salesChannel?: AppleBusinessProfile['salesChannel'];

  @IsBoolean()
  acceptsTradeIns!: boolean;

  @IsIn(PRICE_CURRENCIES, {
    message: 'Indicá en qué moneda manejás tus precios.',
  })
  priceCurrency!: AppleBusinessProfile['priceCurrency'];
}

export class RegisterDto {
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  firstName!: string;

  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  lastName!: string;

  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  companyName!: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.replace(/\D/g, '') : value,
  )
  @Matches(/^\d{11}$/, { message: 'Ingresá un CUIT de 11 dígitos.' })
  taxId!: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail({}, { message: 'Ingresá un correo electrónico válido.' })
  @MaxLength(255)
  email!: string;

  @IsString()
  @MinLength(12, {
    message: 'La contraseña debe tener al menos 12 caracteres.',
  })
  @MaxLength(128)
  @Matches(/[a-z]/, { message: 'La contraseña debe incluir una minúscula.' })
  @Matches(/[A-Z]/, { message: 'La contraseña debe incluir una mayúscula.' })
  @Matches(/\d/, { message: 'La contraseña debe incluir un número.' })
  password!: string;

  /** Must match the Terms version currently published on the site. */
  @IsIn(ACCEPTED_TERMS_VERSIONS, {
    message: 'Debés aceptar los Términos y la Política de privacidad vigentes.',
  })
  acceptedTermsVersion!: string;

  /** Defaults to GENERAL so older clients keep registering unchanged. */
  @IsOptional()
  @IsIn(BUSINESS_VERTICALS, { message: 'Elegí el rubro de tu negocio.' })
  businessVertical?: BusinessVertical;

  /** Required for the APPLE and ANDROID verticals, ignored otherwise. */
  @ValidateIf((dto: RegisterDto) => isPhoneVertical(dto.businessVertical))
  @IsDefined({ message: 'Completá las preguntas sobre tu negocio.' })
  @ValidateNested()
  @Type(() => AppleBusinessProfileDto)
  businessProfile?: AppleBusinessProfileDto;
}
