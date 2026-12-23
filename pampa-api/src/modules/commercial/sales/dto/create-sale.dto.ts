import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

export class SaleItemInputDto {
  /** Not needed for serialized device lines or goods not loaded yet. */
  @ValidateIf((item: SaleItemInputDto) => !item.deviceId && !item.customName)
  @IsUUID()
  productId!: string;

  /**
   * Goods not loaded in the catalog yet, described by hand: they need a
   * unitPrice (final, no tax added) and never touch the stock.
   */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Matches(/\S/, { message: 'Escribí el nombre del producto sin cargar.' })
  customName?: string;

  /** A serialized unit (IMEI) from the Apple vertical: quantity is always 1. */
  @IsOptional()
  @IsUUID()
  deviceId?: string;

  /** Device lines only: retail (default) or wholesale USD price. */
  @IsOptional()
  @IsIn(['RETAIL', 'WHOLESALE'])
  priceList?: 'RETAIL' | 'WHOLESALE';

  /**
   * Device lines only: warranty days for this sale, overriding the unit's
   * and the company's default (0 = sold without warranty).
   */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(3650)
  warrantyDays?: number;

  @IsOptional()
  @IsUUID()
  variantId?: string;

  /** Ignored for device lines (always 1). */
  @ValidateIf((item: SaleItemInputDto) => !item.deviceId)
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0.001)
  quantity!: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  discountPercent?: number;

  /**
   * Unit price agreed at the point of sale (before tax). Below the list price
   * it is stored as a discount. Takes precedence over discountPercent.
   */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  unitPrice?: number;

  /** Wholesale: price the buyer is meant to resell at. Informative only. */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  resalePrice?: number;
}

export class CreateSaleDto {
  @IsUUID()
  branchId!: string;

  @IsUUID()
  warehouseId!: string;

  @IsOptional()
  @IsUUID()
  clientId?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => SaleItemInputDto)
  items!: SaleItemInputDto[];

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  /** Card surcharge over the total, added to the sale as its own line. */
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(100)
  surchargePercent?: number;
}
