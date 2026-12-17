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
import { CreatePersonDto } from './dto/create-person.dto';
import { UpdatePersonDto } from './dto/update-person.dto';
import { UserResponse } from './dto/user-response.dto';
import { PeopleService } from './services/people.service';

@Controller()
export class PeopleController {
  constructor(private readonly people: PeopleService) {}

  @Authorize('clientUser.manage')
  @Get('clients/:clientId/people')
  list(
    @Param('clientId') clientId: string,
    @Query() query: PageQuery,
  ): Promise<Page<UserResponse>> {
    return this.people.list(clientId, query);
  }

  @Authorize('clientUser.register')
  @Post('clients/:clientId/people')
  create(
    @CurrentActor() actor: Actor,
    @Param('clientId') clientId: string,
    @Body() body: CreatePersonDto,
  ): Promise<UserResponse> {
    return this.people.create(actor, clientId, body);
  }

  @Authorize('clientUser.manage')
  @Patch('people/:id')
  update(
    @CurrentActor() actor: Actor,
    @Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string,
    @IfMatchVersion() version: number,
    @Body() body: UpdatePersonDto,
  ): Promise<UserResponse> {
    return this.people.update(actor, id, version, body);
  }
}
