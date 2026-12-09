import {
  Controller,
  Get,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  StreamableFile,
} from '@nestjs/common';
import { ApiBearerAuth, ApiProduces, ApiTags } from '@nestjs/swagger';
import {
  P,
  type Actor,
  type AttendanceDetail,
  type PhotoKind,
  type PhotoPayload,
} from '@remcheck/contracts';
import { CurrentActor } from '../auth/decorators.js';
import { RpcClient } from '../rpc/rpc-client.js';

enum Kind {
  in = 'in',
  out = 'out',
}

/** Open to every signed-in user; the attendance service hides other people's records. */
@ApiTags('attendance records')
@ApiBearerAuth()
@Controller('attendance')
export class AttendanceRecordsController {
  constructor(private readonly rpc: RpcClient) {}

  @Get(':id')
  get(@CurrentActor() actor: Actor, @Param('id', ParseUUIDPipe) id: string) {
    return this.rpc.send<AttendanceDetail>('attendance', P.ATTENDANCE_GET, actor, { id });
  }

  @Get(':id/photos/:kind')
  @ApiProduces('image/jpeg', 'image/png', 'image/webp')
  async photo(
    @CurrentActor() actor: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('kind', new ParseEnumPipe(Kind)) kind: PhotoKind,
  ) {
    const { base64, mime } = await this.rpc.send<PhotoPayload>(
      'attendance',
      P.ATTENDANCE_PHOTO,
      actor,
      { id, kind },
    );
    return new StreamableFile(Buffer.from(base64, 'base64'), {
      type: mime,
      disposition: 'inline',
    });
  }
}
