import { BadRequestException } from '@nestjs/common';

import type { LockType } from '../repairs/dto/repair.dto';

/**
 * Validates how the customer's phone is unlocked so the technician can test it.
 * A pattern is the ordered list of touched dots of the 3x3 grid (1 = top left,
 * 9 = bottom right), e.g. "1-5-9-6": Android needs at least 4 distinct dots.
 */
export function normalizeLock(
  type: LockType | undefined,
  code: string | undefined,
): { lock_type: LockType; lock_code: string | null } | undefined {
  if (type === undefined && code === undefined) return undefined;
  const lockType = type ?? 'NONE';
  if (lockType === 'NONE') return { lock_type: 'NONE', lock_code: null };
  const value = code?.trim();
  if (!value) {
    throw new BadRequestException(
      lockType === 'PATTERN'
        ? 'Dibujá el patrón de desbloqueo.'
        : 'Ingresá el código de desbloqueo.',
    );
  }
  if (lockType === 'PIN' && !/^\d{4,16}$/.test(value)) {
    throw new BadRequestException('El PIN debe tener entre 4 y 16 números.');
  }
  if (lockType === 'PATTERN') {
    const dots = value.split('-');
    const valid =
      dots.length >= 4 &&
      dots.length <= 9 &&
      dots.every((dot) => /^[1-9]$/.test(dot)) &&
      new Set(dots).size === dots.length;
    if (!valid) {
      throw new BadRequestException(
        'El patrón debe unir al menos 4 puntos distintos.',
      );
    }
  }
  return { lock_type: lockType, lock_code: value };
}
