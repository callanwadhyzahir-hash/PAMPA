import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';

import { SubmitOrderItemDto } from './submit-order.dto';

export class ShippingQuoteDto {
  @IsString()
  @Length(4, 10)
  postalCode!: string;

  @IsString()
  @Matches(/^[A-Za-z]$/, { message: 'Provincia inválida.' })
  province!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => SubmitOrderItemDto)
  items!: SubmitOrderItemDto[];
}
