import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Authorize, IfMatchVersion, Page, PageQuery } from '@common';
import { ClientResponse } from './dto/client-response.dto';
import { CreateClientDto } from './dto/create-client.dto';
import { UpdateClientDto } from './dto/update-client.dto';
import { ClientsService } from './services/clients.service';

@Controller('clients')
export class ClientsController {
  constructor(private readonly clients: ClientsService) {}

  @Authorize('client.manage')
  @Get()
  list(@Query() query: PageQuery): Promise<Page<ClientResponse>> {
    return this.clients.list(query);
  }

  @Authorize('client.manage')
  @Get(':id')
  get(@Param('id') id: string): Promise<ClientResponse> {
    return this.clients.get(id);
  }

  @Authorize('client.manage')
  @Post()
  create(@Body() body: CreateClientDto): Promise<ClientResponse> {
    return this.clients.create(body);
  }

  @Authorize('client.manage')
  @Patch(':id')
  update(
    @Param('id') id: string,
    @IfMatchVersion() version: number,
    @Body() body: UpdateClientDto,
  ): Promise<ClientResponse> {
    return this.clients.update(id, version, body);
  }
}
