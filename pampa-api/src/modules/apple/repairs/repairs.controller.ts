import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';

import { AI_PERMISSIONS } from '../../ai/ai.permissions';
import { CurrentSecurityContext } from '../../auth/decorators/current-security-context.decorator';
import { Public } from '../../auth/decorators/public.decorator';
import { RequirePermissions } from '../../auth/decorators/require-permissions.decorator';
import type { SecurityContext } from '../../auth/types/security-context';
import { APPLE_PERMISSIONS } from '../apple.permissions';
import {
  AddRepairNoteDto,
  AddRepairPartDto,
  ChangeRepairStatusDto,
  ChargeRepairDepositDto,
  ChargeRepairDto,
  CreateRepairDto,
  RepairApprovalDto,
  RepairVoiceDto,
  UpdateRepairDto,
} from './dto/repair.dto';
import { RepairVoiceService } from './repair-voice.service';
import { RepairsService } from './repairs.service';

/** Two minutes of voice; also under the web proxy's body limit. */
const MAX_AUDIO_BYTES = 4 * 1024 * 1024;
const AUDIO_TYPES = new Set([
  'audio/webm',
  'video/webm',
  'audio/mp4',
  'video/mp4',
  'audio/x-m4a',
  'audio/ogg',
  'audio/mpeg',
  'audio/wav',
]);

@ApiTags('Apple')
@ApiCookieAuth('pampa_access')
@Controller('apple/repairs')
export class RepairsController {
  constructor(
    private readonly service: RepairsService,
    private readonly voice: RepairVoiceService,
  ) {}

  @Get()
  @RequirePermissions(APPLE_PERMISSIONS.repairsRead)
  findAll(
    @CurrentSecurityContext() context: SecurityContext,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return this.service.findAll(context, { status, search });
  }

  @Get(':id')
  @RequirePermissions(APPLE_PERMISSIONS.repairsRead)
  findOne(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findOne(context, id);
  }

  @Post()
  @RequirePermissions(APPLE_PERMISSIONS.repairsManage)
  create(
    @CurrentSecurityContext() context: SecurityContext,
    @Body() input: CreateRepairDto,
  ) {
    return this.service.create(context, input);
  }

  /** Dictated intake: returns the fields to review, never creates the order. */
  @Post('voice-intake')
  @RequirePermissions(AI_PERMISSIONS.use, APPLE_PERMISSIONS.repairsManage)
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: MAX_AUDIO_BYTES } }),
  )
  voiceIntake(
    @CurrentSecurityContext() context: SecurityContext,
    @Body() input: RepairVoiceDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file?.size) throw new BadRequestException('No llegó ningún audio.');
    const mimeType = file.mimetype.split(';')[0].trim().toLowerCase();
    if (!AUDIO_TYPES.has(mimeType)) {
      throw new BadRequestException('Formato de audio no soportado.');
    }
    return this.voice.extract(context, {
      buffer: file.buffer,
      mimeType,
      durationSeconds: input.durationSeconds,
    });
  }

  @Patch(':id')
  @RequirePermissions(APPLE_PERMISSIONS.repairsManage)
  update(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateRepairDto,
  ) {
    return this.service.update(context, id, input);
  }

  @Post(':id/status')
  @RequirePermissions(APPLE_PERMISSIONS.repairsManage)
  changeStatus(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: ChangeRepairStatusDto,
  ) {
    return this.service.changeStatus(context, id, input);
  }

  @Post(':id/notes')
  @RequirePermissions(APPLE_PERMISSIONS.repairsManage)
  addNote(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: AddRepairNoteDto,
  ) {
    return this.service.addNote(context, id, input);
  }

  @Post(':id/parts')
  @RequirePermissions(APPLE_PERMISSIONS.repairsManage)
  addPart(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: AddRepairPartDto,
  ) {
    return this.service.addPart(context, id, input);
  }

  @Delete(':id/parts/:partId')
  @RequirePermissions(APPLE_PERMISSIONS.repairsManage)
  removePart(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('partId', ParseUUIDPipe) partId: string,
  ) {
    return this.service.removePart(context, id, partId);
  }

  @Post(':id/charge')
  @RequirePermissions(APPLE_PERMISSIONS.repairsManage, 'sales.create')
  charge(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: ChargeRepairDto,
  ) {
    return this.service.charge(context, id, input);
  }

  @Post(':id/deposit')
  @RequirePermissions(APPLE_PERMISSIONS.repairsManage, 'sales.create')
  chargeDeposit(
    @CurrentSecurityContext() context: SecurityContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: ChargeRepairDepositDto,
  ) {
    return this.service.chargeDeposit(context, id, input);
  }
}

@ApiTags('Apple')
@Public()
@Controller('public/repairs')
export class PublicRepairsController {
  constructor(private readonly service: RepairsService) {}

  @Get(':token')
  track(@Param('token') token: string) {
    return this.service.track(token.slice(0, 64));
  }

  /** The customer answers the quote; the unguessable token is the credential. */
  @Post(':token/approval')
  decide(@Param('token') token: string, @Body() input: RepairApprovalDto) {
    return this.service.decideApproval(token.slice(0, 64), input);
  }
}
