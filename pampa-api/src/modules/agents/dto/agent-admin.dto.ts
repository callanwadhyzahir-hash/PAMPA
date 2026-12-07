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

export class CreateAgentDto {
  @IsUUID()
  ownerCompanyId!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name!: string;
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
