import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDefined,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

import { ImeiCheckDto } from '../../../apple/shared/imei-check';
import { IsImei } from '../../../apple/shared/is-imei.validator';
import {
  DEVICE_CONDITIONS,
  DEVICE_GRADES,
} from '../../../apple/shared/devices';

/** The used device the customer hands over as part of the payment. */
export class TradeInDeviceDto {
  @IsOptional()
  @IsImei()
  imei?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  serialNumber?: string;

  @IsString()
  @Length(2, 100)
  model!: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  capacity?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  color?: string;

  @IsOptional()
  @IsIn(DEVICE_CONDITIONS)
  condition?: (typeof DEVICE_CONDITIONS)[number];

  @IsOptional()
  @IsIn(DEVICE_GRADES)
  grade?: (typeof DEVICE_GRADES)[number];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  batteryHealth?: number;

  /** Suggested resale price in USD (optional, can be set later). */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  priceUsd?: number;

  /** Send it straight to the technical service for a check-up. */
  @IsOptional()
  @IsBoolean()
  needsRepair?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;

  /** Theft check (ENACOM + owner account) done before accepting the unit. */
  @IsOptional()
  @ValidateNested()
  @Type(() => ImeiCheckDto)
  imeiCheck?: ImeiCheckDto;
}

export class PaymentItemDto {
  @IsIn([
    'CASH',
    'BANK_TRANSFER',
    'DEBIT_CARD',
    'CREDIT_CARD',
    'MERCADO_PAGO_MANUAL',
    'OTHER',
    'TRADE_IN',
  ])
  method!:
    | 'CASH'
    | 'BANK_TRANSFER'
    | 'DEBIT_CARD'
    | 'CREDIT_CARD'
    | 'MERCADO_PAGO_MANUAL'
    | 'OTHER'
    | 'TRADE_IN';

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount!: number;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  reference?: string;

  /** Required for TRADE_IN: the device received ("plan canje"). */
  @ValidateIf((item: PaymentItemDto) => item.method === 'TRADE_IN')
  @IsDefined({ message: 'Cargá los datos del equipo recibido en canje.' })
  @ValidateNested()
  @Type(() => TradeInDeviceDto)
  tradeIn?: TradeInDeviceDto;
}

export class CreatePaymentDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => PaymentItemDto)
  items!: PaymentItemDto[];

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class CancelPaymentDto {
  @IsString()
  @Length(3, 1000)
  reason!: string;
}
