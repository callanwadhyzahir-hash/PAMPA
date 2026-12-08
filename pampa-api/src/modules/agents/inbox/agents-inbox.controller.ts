import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { CurrentSecurityContext } from '../../auth/decorators/current-security-context.decorator';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import type { SecurityContext } from '../../auth/types/security-context';
import { AgentsInboxService } from './agents-inbox.service';
import { InboxReplyDto, UpdateInboxConversationDto } from './dto/inbox.dto';

export const AGENTS_INBOX_PERMISSION = 'agents.inbox';

@ApiTags('Agents - Inbox')
@ApiCookieAuth('pampa_access')
@ApiUnauthorizedResponse({ description: 'Sesión ausente o inválida.' })
@ApiForbiddenResponse({ description: 'Permiso insuficiente.' })
@Controller('agents/inbox')
export class AgentsInboxController {
  constructor(private readonly service: AgentsInboxService) {}

  @Get()
  @RequirePermissions(AGENTS_INBOX_PERMISSION)
  overview(@CurrentSecurityContext() context: SecurityContext) {
    return this.service.overview(context);
  }

  @Get('conversations/:id')
  @RequirePermissions(AGENTS_INBOX_PERMISSION)
  messages(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.messages({ companyId: context.companyId }, id);
  }

  @Post('conversations/:id/reply')
  @RequirePermissions(AGENTS_INBOX_PERMISSION)
  reply(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: InboxReplyDto,
  ) {
    return this.service.reply(
      context,
      { companyId: context.companyId },
      id,
      dto.text,
    );
  }

  @Patch('conversations/:id')
  @RequirePermissions(AGENTS_INBOX_PERMISSION)
  update(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateInboxConversationDto,
  ) {
    return this.service.update({ companyId: context.companyId }, id, dto);
  }
}
