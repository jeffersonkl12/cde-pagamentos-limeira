import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Authorize, IfMatchVersion, Page, PageQuery } from '@common';
import { CreateDesignerDto } from './dto/create-designer.dto';
import { DesignerResponse } from './dto/designer-response.dto';
import { UpdateDesignerDto } from './dto/update-designer.dto';
import { DesignersService } from './services/designers.service';

@Controller('designers')
export class DesignersController {
  constructor(private readonly designers: DesignersService) {}

  @Authorize('designer.manage')
  @Get()
  list(@Query() query: PageQuery): Promise<Page<DesignerResponse>> {
    return this.designers.list(query);
  }

  @Authorize('designer.manage')
  @Post()
  create(@Body() body: CreateDesignerDto): Promise<DesignerResponse> {
    return this.designers.create(body);
  }

  @Authorize('designer.manage')
  @Patch(':id')
  update(
    @Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string,
    @IfMatchVersion() version: number,
    @Body() body: UpdateDesignerDto,
  ): Promise<DesignerResponse> {
    return this.designers.update(id, version, body);
  }
}
