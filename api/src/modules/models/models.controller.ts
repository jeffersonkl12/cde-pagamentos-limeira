import {
  Controller,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { Authorize, CurrentActor } from '@common';
import type { Actor } from '@domain';
import { ConversionResponse } from './dto/conversion-response.dto';
import { FragmentsService } from './services/fragments.service';

@Controller('files')
export class ModelsController {
  constructor(private readonly fragments: FragmentsService) {}

  /** State of the conversion of an IFC file to `.frag`. */
  @Authorize('self.access')
  @Get(':id/conversion')
  conversion(
    @CurrentActor() actor: Actor,
    @Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string,
  ): Promise<ConversionResponse> {
    return this.fragments.status(actor, id);
  }

  /** The converted model, for the reader to open without parsing the IFC. */
  @Authorize('self.access')
  @Get(':id/fragments')
  async download(
    @CurrentActor() actor: Actor,
    @Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string,
    @Headers('if-none-match') ifNoneMatch: string | undefined,
    @Res() response: Response,
  ): Promise<void> {
    await this.fragments.send(actor, id, ifNoneMatch, response);
  }
}
