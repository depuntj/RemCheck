import {
  Body,
  Controller,
  Get,
  HttpException,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsISO8601, IsNumber, IsOptional, Matches, Max, Min } from 'class-validator';
import {
  P,
  type Actor,
  type AttendanceDto,
  type ErrorBody,
  type Pattern,
  type TodayView,
} from '@remcheck/contracts';
import { Audit } from '../audit/audit.js';
import { CurrentActor } from '../auth/decorators.js';
import { RpcClient } from '../rpc/rpc-client.js';

/** The part of a multer upload the gateway reads. */
type UploadedPhoto = { buffer: Buffer; size: number };

const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

export class CheckBody {
  @ApiPropertyOptional({ example: -6.2088 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  lat?: number;

  @ApiPropertyOptional({ example: 106.8456 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  lng?: number;

  @ApiPropertyOptional({ example: 25, description: 'GPS accuracy in metres' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100_000)
  accuracyM?: number;
}

const checkSchema = {
  schema: {
    type: 'object',
    required: ['photo'],
    properties: {
      photo: { type: 'string', format: 'binary', description: 'JPEG, PNG or WebP, up to 2 MB' },
      lat: { type: 'number', example: -6.2088 },
      lng: { type: 'number', example: 106.8456 },
      accuracyM: { type: 'number', example: 25, description: 'GPS accuracy in metres' },
    },
  },
};

export class HistoryQuery {
  @ApiProperty({ example: '2026-12-01' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'from must be YYYY-MM-DD' })
  @IsISO8601({ strict: true })
  from: string;

  @ApiProperty({ example: '2026-12-31' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'to must be YYYY-MM-DD' })
  @IsISO8601({ strict: true })
  to: string;
}

const photoUpload = FileInterceptor('photo', { limits: { fileSize: MAX_PHOTO_BYTES, files: 1 } });

@ApiTags('my attendance')
@ApiBearerAuth()
@Controller('attendance/me')
export class MeController {
  constructor(private readonly rpc: RpcClient) {}

  @Get('today')
  today(@CurrentActor() actor: Actor) {
    return this.rpc.send<TodayView>('attendance', P.ATTENDANCE_TODAY, actor);
  }

  @Audit('attendance.checkIn')
  @Post('check-in')
  @ApiConsumes('multipart/form-data')
  @ApiBody(checkSchema)
  @UseInterceptors(photoUpload)
  checkIn(
    @CurrentActor() actor: Actor,
    @Body() body: CheckBody,
    @UploadedFile() photo: UploadedPhoto | undefined,
  ) {
    return this.check(P.ATTENDANCE_CHECK_IN, actor, body, photo);
  }

  @Audit('attendance.checkOut')
  @Post('check-out')
  @ApiConsumes('multipart/form-data')
  @ApiBody(checkSchema)
  @UseInterceptors(photoUpload)
  checkOut(
    @CurrentActor() actor: Actor,
    @Body() body: CheckBody,
    @UploadedFile() photo: UploadedPhoto | undefined,
  ) {
    return this.check(P.ATTENDANCE_CHECK_OUT, actor, body, photo);
  }

  @Get('history')
  history(@CurrentActor() actor: Actor, @Query() query: HistoryQuery) {
    return this.rpc.send<AttendanceDto[]>('attendance', P.ATTENDANCE_HISTORY, actor, query);
  }

  private check(
    pattern: Pattern,
    actor: Actor,
    { lat, lng, accuracyM }: CheckBody,
    photo: UploadedPhoto | undefined,
  ) {
    if (!photo?.size) {
      const body: ErrorBody = { statusCode: 400, code: 'INVALID_PHOTO', message: 'Add a photo' };
      throw new HttpException(body, 400);
    }
    return this.rpc.send<AttendanceDto>('attendance', pattern, actor, {
      photoBase64: photo.buffer.toString('base64'),
      lat,
      lng,
      accuracyM,
    });
  }
}
