import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

import {
  TRADE_IN_ACCESSORIES,
  TRADE_IN_BATTERY,
  TRADE_IN_CONDITIONS,
  type TradeInAccessory,
  type TradeInBattery,
  type TradeInCondition,
} from './trade-in-settings';

export class TradeInAnswersDto {
  @IsString()
  @Length(2, 100)
  model!: string;

  @IsString()
  @Length(1, 20)
  capacity!: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  color?: string;

  @IsIn(TRADE_IN_CONDITIONS)
  condition!: TradeInCondition;

  @IsIn(TRADE_IN_BATTERY)
  battery!: TradeInBattery;

  @IsBoolean()
  unlocked!: boolean;

  @IsBoolean()
  works!: boolean;

  @IsArray()
  @ArrayMaxSize(3)
  @IsIn(TRADE_IN_ACCESSORIES, { each: true })
  accessories!: TradeInAccessory[];
}

export class TradeInRequestDto {
  @ValidateNested()
  @Type(() => TradeInAnswersDto)
  answers!: TradeInAnswersDto;

  /** Device listing to buy with the trade-in; omitted = "solo vender mi iPhone". */
  @IsOptional()
  @IsString()
  @Matches(/^(u|n)\.[A-Za-z0-9_.-]{1,600}$/, { message: 'Equipo inválido.' })
  listingId?: string;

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
  @Matches(/^\d{7,11}$/, { message: 'DNI/CUIT inválido.' })
  customerDocument?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

/** Seller settings; nested maps are normalized by parseTradeInSettings(). */
export class UpdateTradeInSettingsDto {
  @IsBoolean()
  enabled!: boolean;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(720)
  validityHours!: number;

  @IsObject()
  prices!: Record<string, Record<string, number>>;

  @IsObject()
  conditionPercent!: Record<string, number>;

  @IsObject()
  batteryPercent!: Record<string, number>;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  faultPercent!: number;

  @IsObject()
  accessoryBonusUsd!: Record<string, number>;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}
