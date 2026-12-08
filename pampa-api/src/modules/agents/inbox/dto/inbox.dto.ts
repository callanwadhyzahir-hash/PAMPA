import {
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class InboxReplyDto {
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  text!: string;
}

export class UpdateInboxConversationDto {
  /** true = a person attends, the bot only stores messages. */
  @IsOptional()
  @IsBoolean()
  botPaused?: boolean;

  /** false = marked as attended. */
  @IsOptional()
  @IsBoolean()
  needsHuman?: boolean;
}
