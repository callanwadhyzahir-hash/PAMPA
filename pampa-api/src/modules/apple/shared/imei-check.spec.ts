import { BadRequestException } from '@nestjs/common';

import { assertImeiCheckAllowsIntake, describeImeiCheck } from './imei-check';

describe('IMEI theft check', () => {
  it('lets a clean, unlinked unit in', () => {
    expect(() =>
      assertImeiCheckAllowsIntake({ enacom: 'CLEAN', accountLockOff: true }),
    ).not.toThrow();
    expect(() => assertImeiCheckAllowsIntake(undefined)).not.toThrow();
  });

  it('blocks units reported to ENACOM', () => {
    expect(() => assertImeiCheckAllowsIntake({ enacom: 'BLOCKED' })).toThrow(
      BadRequestException,
    );
  });

  it('blocks units still linked to the owner account', () => {
    expect(() =>
      assertImeiCheckAllowsIntake({ enacom: 'CLEAN', accountLockOff: false }),
    ).toThrow(/vinculado/);
  });

  it('describes the check for the register', () => {
    expect(
      describeImeiCheck({
        enacom: 'CLEAN',
        accountLockOff: true,
        sellerName: 'Juan Pérez',
        sellerDocument: '30123456',
      }),
    ).toBe(
      'Verificación de IMEI: ENACOM: habilitado, sin reporte de robo · cuenta del dueño desvinculada (Buscar mi iPhone / Google) · entregado por Juan Pérez, doc. 30123456.',
    );
    expect(describeImeiCheck({ enacom: 'NOT_CHECKED' })).toContain(
      'cuenta del dueño sin verificar',
    );
  });
});
