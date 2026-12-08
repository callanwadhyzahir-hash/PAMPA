import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

export const LEAD_STATUSES = ['NEW', 'CONTACTED', 'WON', 'LOST'] as const;
export const AGENT_KINDS = ['SALES', 'STORE'] as const;

export class CreateAgentDto {
  @IsUUID()
  ownerCompanyId!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name!: string;

  /** SALES = PAMPA's own sales bot; STORE = a client store's bot (default texts + catalog search). */
  @IsOptional()
  @IsIn(AGENT_KINDS)
  kind?: (typeof AGENT_KINDS)[number];
}

export class UpdateAgentDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  tone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20000)
  knowledge?: string;

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID()
  demoCompanyId?: string | null;

  /** WhatsApp Cloud API phone_number_id (digits). null disconnects WhatsApp. */
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Matches(/^\d{5,40}$/)
  whatsappPhoneNumberId?: string | null;

  @IsOptional()
  @IsIn(AGENT_KINDS)
  kind?: (typeof AGENT_KINDS)[number];

  /** Client's WhatsApp Business Account id. null clears it. */
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @Matches(/^\d{5,40}$/)
  whatsappWabaId?: string | null;

  /** Client's permanent system-user token. Write-only; null = use PAMPA's global token. */
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{20,1000}$/)
  whatsappAccessToken?: string | null;

  /** Client app's secret. Write-only; null = use PAMPA's global app secret. */
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @Matches(/^[A-Za-z0-9]{16,128}$/)
  whatsappAppSecret?: string | null;
}

export class SimulatorMessageDto {
  /** Id of the simulated contact, chosen by the admin UI. */
  @IsString()
  @Matches(/^[a-zA-Z0-9_-]{1,60}$/)
  contactKey!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  contactName?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  text!: string;
}

export class LeadQueryDto {
  @IsOptional()
  @IsIn(LEAD_STATUSES)
  status?: (typeof LEAD_STATUSES)[number];
}

export class UpdateLeadDto {
  @IsOptional()
  @IsIn(LEAD_STATUSES)
  status?: (typeof LEAD_STATUSES)[number];

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(2000)
  notes?: string | null;
}
