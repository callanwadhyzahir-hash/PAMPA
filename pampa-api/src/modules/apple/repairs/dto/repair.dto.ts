import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

import { IsImei } from '../../shared/is-imei.validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || undefined : value;

export const REPAIR_STATUSES = [
  'RECEIVED',
  'DIAGNOSING',
  'WAITING_APPROVAL',
  'WAITING_PARTS',
  'IN_REPAIR',
  'READY',
  'DELIVERED',
  'CANCELLED',
] as const;
export type RepairStatus = (typeof REPAIR_STATUSES)[number];

class RepairEditableFields {
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @IsOptional()
  @IsUUID()
  warehouseId?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(50)
  customerPhone?: string;

  @IsOptional()
  @Transform(trim)
  @IsEmail({}, { message: 'Ingresá un email válido.' })
  @MaxLength(255)
  customerEmail?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(40)
  deviceColor?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(255)
  accessories?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(4000)
  diagnosis?: string;

  /** Intake check: { screen: true, faceId: false, ... } plus free notes. */
  @IsOptional()
  @IsObject()
  intakeChecklist?: Record<string, boolean | string>;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  technicianName?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  estimateAmount?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  finalAmount?: number;

  @IsOptional()
  @IsBoolean()
  isWarranty?: boolean;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(3650)
  warrantyDays?: number;

  @IsOptional()
  @IsDateString()
  promisedAt?: string;
}

export class CreateRepairDto extends RepairEditableFields {
  @IsOptional()
  @IsUUID()
  clientId?: string;

  /** Required unless clientId is given (then it is taken from the client). */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(2, 150)
  customerName?: string;

  /** A unit from the shop's own stock (e.g. a trade-in under check-up). */
  @IsOptional()
  @IsUUID()
  deviceId?: string;

  @Transform(trim)
  @IsString()
  @Length(2, 100)
  deviceModel!: string;

  @IsOptional()
  @IsImei()
  imei?: string;

  @Transform(trim)
  @IsString()
  @Length(3, 4000)
  reportedIssue!: string;
}

export class UpdateRepairDto extends RepairEditableFields {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(2, 150)
  customerName?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(2, 100)
  deviceModel?: string;

  @IsOptional()
  @IsImei()
  imei?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(3, 4000)
  reportedIssue?: string;
}

export class ChangeRepairStatusDto {
  @IsIn(REPAIR_STATUSES)
  status!: RepairStatus;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(1000)
  note?: string;

  @IsOptional()
  @IsBoolean()
  visibleToCustomer?: boolean;
}

export class AddRepairNoteDto {
  @Transform(trim)
  @IsString()
  @Length(1, 1000)
  note!: string;

  @IsOptional()
  @IsBoolean()
  visibleToCustomer?: boolean;
}

export class AddRepairPartDto {
  @IsUUID()
  productId!: string;

  @IsOptional()
  @IsUUID()
  variantId?: string;

  @IsOptional()
  @IsUUID()
  warehouseId?: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  quantity!: number;
}

export class ChargeRepairDto {
  @IsUUID()
  branchId!: string;

  @IsUUID()
  warehouseId!: string;
}
