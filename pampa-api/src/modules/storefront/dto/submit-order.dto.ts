import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Matches,
  Min,
  ValidateNested,
} from 'class-validator';

export class SubmitOrderItemDto {
  @IsUUID()
  productId!: string;

  @IsOptional()
  @IsUUID()
  variantId?: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  @Max(9999)
  quantity!: number;
}

export class SubmitOrderDeviceDto {
  @IsString()
  @Matches(/^(u|n)\.[A-Za-z0-9_.-]{1,600}$/, { message: 'Equipo inválido.' })
  listingId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  quantity!: number;
}

export class CheckoutAddressDto {
  @IsString()
  @Length(2, 150)
  street!: string;

  @IsString()
  @Length(1, 20)
  number!: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  floor?: string;

  @IsString()
  @Length(2, 100)
  city!: string;

  @IsString()
  @Matches(/^[A-Za-z]$/, { message: 'Provincia inválida.' })
  province!: string;

  @IsString()
  @Length(4, 10)
  postalCode!: string;

  @IsOptional()
  @IsString()
  @MaxLength(250)
  notes?: string;
}

export class CheckoutDeliveryDto {
  @IsString()
  @Matches(/^(pickup|local|national|envia:[A-Za-z]+:[A-Za-z0-9_.-]+)$/, {
    message: 'Opción de envío inválida.',
  })
  optionId!: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => CheckoutAddressDto)
  address?: CheckoutAddressDto;
}

export class SubmitOrderDto {
  @IsString()
  @Length(2, 150)
  customerName!: string;

  @IsString()
  @Length(6, 50)
  customerPhone!: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  customerEmail?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d{7,11}$/, {
    message: 'El DNI/CUIT debe tener entre 7 y 11 números.',
  })
  customerDocument?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => CheckoutDeliveryDto)
  delivery?: CheckoutDeliveryDto;

  @IsOptional()
  @IsIn(['MERCADOPAGO', 'TRANSFER', 'CASH', 'TO_AGREE'])
  paymentMethod?: 'MERCADOPAGO' | 'TRANSFER' | 'CASH' | 'TO_AGREE';

  /** Regular products. May be empty when the order only has devices. */
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => SubmitOrderItemDto)
  items!: SubmitOrderItemDto[];

  /** IMEI device listings (see StorefrontDevicesService). */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => SubmitOrderDeviceDto)
  devices?: SubmitOrderDeviceDto[];
}
