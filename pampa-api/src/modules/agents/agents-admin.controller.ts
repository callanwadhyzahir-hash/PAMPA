import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { CurrentSecurityContext } from '../auth/decorators/current-security-context.decorator';
import { PlatformAdminGuard } from '../auth/guards/platform-admin.guard';
import type { SecurityContext } from '../auth/types/security-context';
import { AgentsAdminService } from './agents-admin.service';
import {
  InboxReplyDto,
  UpdateInboxConversationDto,
} from './inbox/dto/inbox.dto';
import { AgentsInboxService } from './inbox/agents-inbox.service';
import {
  CreateAgentDto,
  LeadQueryDto,
  SimulatorMessageDto,
  UpdateAgentDto,
  UpdateLeadDto,
} from './dto/agent-admin.dto';

@ApiTags('PlatformAdmin - Agents')
@ApiCookieAuth('pampa_access')
@ApiUnauthorizedResponse({ description: 'Sesión ausente o inválida.' })
@ApiForbiddenResponse({ description: 'Se requiere autoridad de plataforma.' })
@UseGuards(PlatformAdminGuard)
@Controller('platform-admin/agents')
export class AgentsAdminController {
  constructor(
    private readonly service: AgentsAdminService,
    private readonly inbox: AgentsInboxService,
  ) {}

  /** WhatsApp inbox of one agent (e.g. PAMPA's own sales bot). */
  @Get(':id/inbox')
  inboxConversations(@Param('id', ParseUUIDPipe) id: string) {
    return this.inbox.listConversations({ agentId: id });
  }

  @Get(':id/inbox/:conversationId')
  inboxConversation(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
  ) {
    return this.inbox.messages({ agentId: id }, conversationId);
  }

  @Post(':id/inbox/:conversationId/reply')
  inboxReply(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Body() dto: InboxReplyDto,
  ) {
    return this.inbox.reply(context, { agentId: id }, conversationId, dto.text);
  }

  @Patch(':id/inbox/:conversationId')
  inboxUpdate(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
    @Body() dto: UpdateInboxConversationDto,
  ) {
    return this.inbox.update({ agentId: id }, conversationId, dto);
  }

  @Get()
  list() {
    return this.service.list();
  }

  @Post()
  create(
    @CurrentSecurityContext() context: SecurityContext,
    @Body() dto: CreateAgentDto,
  ) {
    return this.service.create(context, dto);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.get(id);
  }

  @Patch(':id')
  update(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAgentDto,
  ) {
    return this.service.update(context, id, dto);
  }

  @Post(':id/whatsapp/check')
  checkWhatsapp(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.checkWhatsapp(context, id);
  }

  @Post(':id/simulator/messages')
  simulatorMessage(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SimulatorMessageDto,
  ) {
    return this.service.sendSimulatorMessage(id, dto);
  }

  @Get(':id/conversations')
  conversations(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.listConversations(id);
  }

  @Get(':id/conversations/:conversationId/messages')
  conversationMessages(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
  ) {
    return this.service.getConversationMessages(id, conversationId);
  }

  @Delete(':id/conversations/:conversationId')
  deleteConversation(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('conversationId', ParseUUIDPipe) conversationId: string,
  ) {
    return this.service.deleteConversation(id, conversationId);
  }

  @Get(':id/leads')
  leads(@Param('id', ParseUUIDPipe) id: string, @Query() query: LeadQueryDto) {
    return this.service.listLeads(id, query);
  }

  @Patch(':id/leads/:leadId')
  updateLead(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('leadId', ParseUUIDPipe) leadId: string,
    @Body() dto: UpdateLeadDto,
  ) {
    return this.service.updateLead(id, leadId, dto);
  }
}
