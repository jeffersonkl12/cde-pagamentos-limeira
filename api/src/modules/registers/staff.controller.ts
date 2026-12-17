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
import {
  Authorize,
  CurrentActor,
  IfMatchVersion,
  Page,
  PageQuery,
} from '@common';
import type { Actor } from '@domain';
import { CreateStaffDto } from './dto/create-staff.dto';
import { UpdateStaffDto } from './dto/update-staff.dto';
import { UserResponse } from './dto/user-response.dto';
import { StaffService } from './services/staff.service';

@Controller('staff')
export class StaffController {
  constructor(private readonly staff: StaffService) {}

  @Authorize('staff.manage')
  @Get()
  list(@Query() query: PageQuery): Promise<Page<UserResponse>> {
    return this.staff.list(query);
  }

  @Authorize('staff.register')
  @Post()
  create(
    @CurrentActor() actor: Actor,
    @Body() body: CreateStaffDto,
  ): Promise<UserResponse> {
    return this.staff.create(actor, body);
  }

  @Authorize('staff.manage')
  @Patch(':id')
  update(
    @CurrentActor() actor: Actor,
    @Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string,
    @IfMatchVersion() version: number,
    @Body() body: UpdateStaffDto,
  ): Promise<UserResponse> {
    return this.staff.update(actor, id, version, body);
  }
}
