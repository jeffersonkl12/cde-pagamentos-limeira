import { Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { Authorize, CurrentActor } from '@common';
import type { Page } from '@common';
import type { Actor } from '@domain';
import { NoticesQuery } from './dto/notice-query.dto';
import { NoticeResponse, UnreadCountResponse } from './dto/notice-response.dto';
import { NoticesService } from './services/notices.service';

@Controller('notices')
export class NoticesController {
  constructor(private readonly notices: NoticesService) {}

  /** The bell: newest first; `?unread=true` leaves out what the person has read. */
  @Authorize('self.access')
  @Get()
  list(
    @CurrentActor() actor: Actor,
    @Query() query: NoticesQuery,
  ): Promise<Page<NoticeResponse>> {
    return this.notices.list(actor, query);
  }

  @Authorize('self.access')
  @Get('unread-count')
  async unreadCount(
    @CurrentActor() actor: Actor,
  ): Promise<UnreadCountResponse> {
    const response = new UnreadCountResponse();
    response.unread = await this.notices.unreadCount(actor);
    return response;
  }

  @Authorize('self.access')
  @Post('read-all')
  @HttpCode(204)
  markAllRead(@CurrentActor() actor: Actor): Promise<void> {
    return this.notices.markAllRead(actor);
  }

  @Authorize('self.access')
  @Post(':id/read')
  @HttpCode(204)
  markRead(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
  ): Promise<void> {
    return this.notices.markRead(actor, id);
  }
}
