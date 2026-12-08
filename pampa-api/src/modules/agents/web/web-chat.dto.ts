import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

/** Random id the visitor's browser keeps; it is the only key to its chat. */
const SESSION_PATTERN = /^[A-Za-z0-9_-]{20,64}$/;

export class WebChatSessionQueryDto {
  @IsString()
  @Matches(SESSION_PATTERN)
  session!: string;
}

export class WebChatMessageDto {
  @IsString()
  @Matches(SESSION_PATTERN)
  session!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  text!: string;
}
