import { BadRequestException } from '@nestjs/common';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

/**
 * Result of the manual check against ENACOM's public IMEI registry
 * (imei.enacom.gob.ar). ENACOM has no public API, so the seller checks it
 * and records what they saw.
 */
export const ENACOM_RESULTS = ['CLEAN', 'BLOCKED', 'NOT_CHECKED'] as const;
export type EnacomResult = (typeof ENACOM_RESULTS)[number];

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || undefined : value;

/** Theft check recorded when a used unit enters stock (purchase or trade-in). */
export class ImeiCheckDto {
  @IsIn(ENACOM_RESULTS)
  enacom!: EnacomResult;

  /**
   * Apple: "Buscar mi iPhone" turned off. Android: Google account removed
   * (FRP). true = verified off, false = still on, omitted = not checked.
   */
  @IsOptional()
  @IsBoolean()
  accountLockOff?: boolean;

  /** Person who sells or hands over the unit. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(150)
  sellerName?: string;

  /** DNI / CUIT / passport of that person. */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(30)
  sellerDocument?: string;
}

/** A unit reported stolen/lost, or still locked to its owner's account, cannot enter stock. */
export function assertImeiCheckAllowsIntake(check?: ImeiCheckDto): void {
  if (!check) return;
  if (check.enacom === 'BLOCKED') {
    throw new BadRequestException(
      'Este IMEI figura bloqueado en ENACOM (robo, hurto o pérdida). No se puede ingresar al stock.',
    );
  }
  if (check.accountLockOff === false) {
    throw new BadRequestException(
      'El equipo sigue vinculado a la cuenta de su dueño (Buscar mi iPhone o cuenta de Google). Pedí que la desvincule antes de recibirlo.',
    );
  }
}

const ENACOM_TEXT: Record<EnacomResult, string> = {
  CLEAN: 'ENACOM: habilitado, sin reporte de robo',
  BLOCKED: 'ENACOM: bloqueado',
  NOT_CHECKED: 'ENACOM: no verificado',
};

/** Human-readable line stored as a device_event (and shown in the intake register). */
export function describeImeiCheck(check: ImeiCheckDto): string {
  const parts = [ENACOM_TEXT[check.enacom]];
  if (check.accountLockOff === true) {
    parts.push('cuenta del dueño desvinculada (Buscar mi iPhone / Google)');
  } else if (check.accountLockOff === undefined) {
    parts.push('cuenta del dueño sin verificar');
  }
  if (check.sellerName || check.sellerDocument) {
    parts.push(
      `entregado por ${[check.sellerName, check.sellerDocument && `doc. ${check.sellerDocument}`].filter(Boolean).join(', ')}`,
    );
  }
  return `Verificación de IMEI: ${parts.join(' · ')}.`;
}

export const IMEI_CHECK_EVENT = 'IMEI_CHECK';
