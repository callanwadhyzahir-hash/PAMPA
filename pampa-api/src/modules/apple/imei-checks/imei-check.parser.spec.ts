import { parseImeiCheckResponse } from './imei-check.parser';

describe('parseImeiCheckResponse', () => {
  it('reads a clean device with Find My off', () => {
    expect(
      parseImeiCheckResponse({
        status: 'successful',
        properties: {
          deviceName: 'iPhone 13 128GB',
          gsmaBlacklisted: false,
          fmiOn: false,
        },
      }),
    ).toEqual({
      status: 'CLEAN',
      icloudLock: false,
      modelName: 'iPhone 13 128GB',
    });
  });

  it('flags a blacklisted device from a text status', () => {
    const parsed = parseImeiCheckResponse({
      status: 'successful',
      properties: { blacklistStatus: 'Blacklisted', 'Find My iPhone': 'ON' },
    });
    expect(parsed.status).toBe('BLACKLISTED');
    expect(parsed.icloudLock).toBe(true);
  });

  it('keeps BLACKLISTED when any blacklist field reports it', () => {
    expect(
      parseImeiCheckResponse({
        status: 'successful',
        properties: {
          gsmaBlacklisted: false,
          usBlockStatus: 'Clean',
          blacklistRecords: 'Reported stolen',
        },
      }).status,
    ).toBe('BLACKLISTED');
  });

  it('is UNKNOWN when no blacklist field is present', () => {
    expect(
      parseImeiCheckResponse({
        status: 'successful',
        properties: { deviceName: 'Galaxy A54' },
      }).status,
    ).toBe('UNKNOWN');
  });

  it('reads "none" and "inactive" as no activation lock', () => {
    expect(
      parseImeiCheckResponse({
        status: 'successful',
        properties: { icloudLock: 'none' },
      }).icloudLock,
    ).toBe(false);
    expect(
      parseImeiCheckResponse({
        status: 'successful',
        properties: { fmiStatus: 'Inactive' },
      }).icloudLock,
    ).toBe(false);
  });

  it('is FAILED when the provider did not complete the check', () => {
    expect(
      parseImeiCheckResponse({ status: 'failed', properties: {} }).status,
    ).toBe('FAILED');
  });
});

describe('parseImeiCheckResponse with documented provider fields', () => {
  it('reads usaBlockStatus and fmiOn from the documented sample', () => {
    expect(
      parseImeiCheckResponse({
        status: 'successful',
        properties: {
          deviceName: 'iPhone 11 Pro',
          simLock: true,
          fmiOn: true,
          lostMode: 'false',
          usaBlockStatus: 'Clean',
        },
      }),
    ).toEqual({
      status: 'CLEAN',
      icloudLock: true,
      modelName: 'iPhone 11 Pro',
    });
  });

  it('treats a carrier SIM lock as unrelated to theft', () => {
    expect(
      parseImeiCheckResponse({
        status: 'successful',
        properties: { simLock: true },
      }).status,
    ).toBe('UNKNOWN');
  });

  it('maps "unsuccessful" (no data for the IMEI) to UNKNOWN', () => {
    expect(
      parseImeiCheckResponse({ status: 'unsuccessful', properties: {} }).status,
    ).toBe('UNKNOWN');
  });

  it('maps a still-processing check to FAILED so it is not cached', () => {
    expect(parseImeiCheckResponse({ status: 'processing' }).status).toBe(
      'FAILED',
    );
  });
});
