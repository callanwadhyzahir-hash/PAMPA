import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';

import { Public } from '../../auth/decorators/public.decorator';
import { AgentWebChatService } from './agent-web-chat.service';
import { WebChatMessageDto, WebChatSessionQueryDto } from './web-chat.dto';

@ApiTags('Public Storefront')
@Public()
@Controller('storefront/:slug/chat')
export class AgentWebChatController {
  constructor(private readonly service: AgentWebChatService) {}

  @Get()
  status(@Param('slug') slug: string) {
    return this.service.status(slug);
  }

  @Get('messages')
  messages(
    @Param('slug') slug: string,
    @Query() query: WebChatSessionQueryDto,
  ) {
    return this.service.messages(slug, query.session);
  }

  @Post('messages')
  @HttpCode(200)
  send(
    @Param('slug') slug: string,
    @Body() input: WebChatMessageDto,
    @Req() request: Request,
  ) {
    return this.service.send(
      slug,
      input.session,
      input.text,
      request.ip ?? request.socket.remoteAddress ?? 'unknown',
    );
  }
}
