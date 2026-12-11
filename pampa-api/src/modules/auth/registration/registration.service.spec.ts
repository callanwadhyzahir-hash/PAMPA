import { EmailVerificationNotifierService } from '../email-verification/email-verification-notifier.service';
import { EmailVerificationRepository } from '../email-verification/email-verification.repository';
import { EmailVerificationService } from '../email-verification/email-verification.service';
import { SecurityAuditService } from '../audit/security-audit.service';
import { RegisterDto } from '../dto/register.dto';
import { RegistrationRepository } from './registration.repository';
import { RegistrationService } from './registration.service';

const dto: RegisterDto = {
  firstName: 'Ana',
  lastName: 'Perez',
  companyName: 'ACME SRL',
  taxId: '20304050607',
  email: 'new@example.com',
  password: 'Str0ngPassword123',
  acceptedTermsVersion: '2026-12-03',
};

const createdTenant = {
  userId: 'user-id',
  companyId: 'company-id',
  email: dto.email,
  firstName: dto.firstName,
};

describe('RegistrationService', () => {
  const repository = { create: jest.fn() };

  beforeEach(() => jest.clearAllMocks());

  it('requests email verification with the data of the tenant that was just created', async () => {
    repository.create.mockResolvedValue(createdTenant);
    const emailVerification = { sendVerification: jest.fn() };
    const service = new RegistrationService(
      repository as unknown as RegistrationRepository,
      emailVerification as unknown as EmailVerificationService,
    );

    const result = await service.register(dto);

    expect(result).toEqual({ userId: 'user-id', companyId: 'company-id' });
    expect(emailVerification.sendVerification).toHaveBeenCalledWith({
      userId: 'user-id',
      companyId: 'company-id',
      email: dto.email,
      firstName: dto.firstName,
    });
  });

  it('does not undo the already-created tenant when Resend fails to deliver the verification email', async () => {
    repository.create.mockResolvedValue(createdTenant);
    const notifier = { sendVerification: jest.fn() };
    const audit = { record: jest.fn() };
    // Uses the real EmailVerificationService (not a mock) so this proves the
    // full chain: a Resend rejection is caught inside sendVerification() and
    // never bubbles up to RegistrationService — the transaction that created
    // the company/OWNER already committed before this call even starts.
    const emailVerification = new EmailVerificationService(
      {
        createToken: jest.fn().mockResolvedValue({ id: 'token-id' }),
      } as unknown as EmailVerificationRepository,
      notifier as unknown as EmailVerificationNotifierService,
      audit as unknown as SecurityAuditService,
    );
    notifier.sendVerification.mockRejectedValue(
      new Error('Resend unavailable'),
    );
    const service = new RegistrationService(
      repository as unknown as RegistrationRepository,
      emailVerification,
    );

    const result = await service.register(dto);

    expect(result).toEqual({ userId: 'user-id', companyId: 'company-id' });
    expect(repository.create).toHaveBeenCalledTimes(1);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: 'EMAIL_VERIFICATION_DELIVERY_FAILED',
      }),
    );
  });

  it('stores GENERAL with no profile when the vertical is omitted', async () => {
    repository.create.mockResolvedValue(createdTenant);
    const service = new RegistrationService(
      repository as unknown as RegistrationRepository,
      { sendVerification: jest.fn() } as unknown as EmailVerificationService,
    );

    await service.register(dto);

    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        businessVertical: 'GENERAL',
        businessProfile: null,
      }),
    );
  });

  it('stores the Apple onboarding answers for the APPLE vertical', async () => {
    repository.create.mockResolvedValue(createdTenant);
    const service = new RegistrationService(
      repository as unknown as RegistrationRepository,
      { sendVerification: jest.fn() } as unknown as EmailVerificationService,
    );
    const businessProfile = {
      activity: 'SALES_AND_REPAIR' as const,
      salesChannel: 'RETAIL_AND_WHOLESALE' as const,
      acceptsTradeIns: true,
      priceCurrency: 'USD' as const,
    };

    await service.register({
      ...dto,
      businessVertical: 'APPLE',
      businessProfile,
    });

    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({ businessVertical: 'APPLE', businessProfile }),
    );
  });

  it('completes the Android profile: always repairs and sells retail', async () => {
    repository.create.mockResolvedValue(createdTenant);
    const service = new RegistrationService(
      repository as unknown as RegistrationRepository,
      { sendVerification: jest.fn() } as unknown as EmailVerificationService,
    );

    await service.register({
      ...dto,
      businessVertical: 'ANDROID',
      businessProfile: { acceptsTradeIns: false, priceCurrency: 'ARS' },
    });

    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        businessVertical: 'ANDROID',
        businessProfile: {
          activity: 'SALES_AND_REPAIR',
          salesChannel: 'RETAIL',
          acceptsTradeIns: false,
          priceCurrency: 'ARS',
        },
      }),
    );
  });

  it('rejects an incomplete Apple profile', async () => {
    const service = new RegistrationService(
      repository as unknown as RegistrationRepository,
      { sendVerification: jest.fn() } as unknown as EmailVerificationService,
    );
    await expect(
      service.register({
        ...dto,
        businessVertical: 'APPLE',
        businessProfile: { acceptsTradeIns: false, priceCurrency: 'ARS' },
      }),
    ).rejects.toThrow('Completá las preguntas');
  });
});
