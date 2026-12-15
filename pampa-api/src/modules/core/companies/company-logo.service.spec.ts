import { NotFoundException } from '@nestjs/common';

import type { SecurityContext } from '../../auth/types/security-context';
import { CompanyLogoService } from './company-logo.service';

const companyId = '11111111-1111-4111-8111-111111111111';
const context = { companyId } as SecurityContext;
const file = { mimetype: 'image/png', buffer: Buffer.from('png') };

describe('CompanyLogoService', () => {
  const companies = { findCurrent: jest.fn(), setLogo: jest.fn() };
  const storage = { upload: jest.fn(), delete: jest.fn() };
  const processor = { process: jest.fn() };
  const service = new CompanyLogoService(
    companies as never,
    storage as never,
    processor,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    processor.process.mockResolvedValue({
      buffer: Buffer.from('webp'),
      contentType: 'image/webp',
    });
    storage.upload.mockImplementation((pathname: string) =>
      Promise.resolve({ pathname, url: `https://site.test/media/${pathname}` }),
    );
    companies.setLogo.mockResolvedValue({ id: companyId });
  });

  it('stores the logo under its company and deletes the previous one', async () => {
    const old = `logos/${companyId}/${companyId}/old.webp`;
    companies.findCurrent.mockResolvedValue({
      logo_url: `https://site.test/media/${old}`,
    });

    await service.upload(context, file);

    expect(companies.setLogo).toHaveBeenCalledWith(
      companyId,
      expect.stringContaining(`/media/logos/${companyId}/${companyId}/`),
    );
    expect(storage.delete).toHaveBeenCalledWith(old);
  });

  it('never deletes a file outside its own company', async () => {
    companies.findCurrent.mockResolvedValue({
      logo_url: 'https://site.test/media/logos/other/other/logo.webp',
    });

    await service.remove(context);

    expect(companies.setLogo).toHaveBeenCalledWith(companyId, null);
    expect(storage.delete).not.toHaveBeenCalled();
  });

  it('cleans the new file when the company cannot be updated', async () => {
    companies.findCurrent.mockResolvedValue(null);
    companies.setLogo.mockResolvedValue(null);

    await expect(service.upload(context, file)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(storage.delete).toHaveBeenCalledTimes(1);
  });
});
