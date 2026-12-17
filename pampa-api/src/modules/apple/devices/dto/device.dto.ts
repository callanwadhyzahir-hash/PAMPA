import { OmitType, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

import {
  DEVICE_CONDITIONS,
  DEVICE_GRADES,
  type DeviceCondition,
} from '../../shared/devices';
import { ImeiCheckDto } from '../../shared/imei-check';
import { IsImei } from '../../shared/is-imei.validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || undefined : value;

export class CreateDeviceDto {
  @IsOptional()
  @IsImei()
  imei?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(40)
  serialNumber?: string;

  @Transform(trim)
  @IsString()
  @Length(2, 100)
  model!: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(20)
  capacity?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(40)
  color?: string;

  @IsIn(DEVICE_CONDITIONS)
  condition!: DeviceCondition;

  @IsOptional()
  @IsIn(DEVICE_GRADES)
  grade?: (typeof DEVICE_GRADES)[number];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  batteryHealth?: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  costUsd!: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  priceUsd!: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  wholesalePriceUsd?: number;

  @IsOptional()
  @IsUUID()
  warehouseId?: string;

  @IsOptional()
  @IsIn(['PURCHASE', 'CONSIGNMENT'])
  origin?: 'PURCHASE' | 'CONSIGNMENT';

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(150)
  supplier?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(3650)
  /** Null or omitted = the company default for the unit's condition. */
  warrantyDays?: number | null;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(2000)
  notes?: string;

  /** Keep this unit out of the online store. */
  @IsOptional()
  @IsBoolean()
  hiddenFromStore?: boolean;

  /** Theft check done at intake. Only read on create. */
  @IsOptional()
  @ValidateNested()
  @Type(() => ImeiCheckDto)
  imeiCheck?: ImeiCheckDto;
}

export class UpdateDeviceDto extends PartialType(
  OmitType(CreateDeviceDto, ['imeiCheck'] as const),
) {}

export class BulkCreateDevicesDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => CreateDeviceDto)
  devices!: CreateDeviceDto[];
}

export class ChangeDeviceStatusDto {
  @IsIn(['IN_STOCK', 'RESERVED', 'IN_REPAIR', 'RETURNED'])
  status!: 'IN_STOCK' | 'RESERVED' | 'IN_REPAIR' | 'RETURNED';

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500)
  note?: string;
}
