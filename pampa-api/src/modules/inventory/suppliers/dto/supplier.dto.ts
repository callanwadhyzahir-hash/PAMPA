import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value;
const emptyToNull = ({ value }: { value: unknown }) => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

export class CreateSupplierDto {
  @Transform(trim)
  @IsString()
  @Length(2, 150)
  name!: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @Matches(/^[+\d][\d\s()-]{5,39}$/, {
    message:
      'El teléfono sólo puede tener números, espacios, +, ( ) y guiones.',
  })
  phone?: string | null;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(1000)
  notes?: string | null;
}

export class UpdateSupplierDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(2, 150)
  name?: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @Matches(/^[+\d][\d\s()-]{5,39}$/, {
    message:
      'El teléfono sólo puede tener números, espacios, +, ( ) y guiones.',
  })
  phone?: string | null;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(1000)
  notes?: string | null;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
