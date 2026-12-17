import {
  Body,
  Controller,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { Authorize, CurrentActor } from '@common';
import type { Actor } from '@domain';
import { MeResponse } from './dto/me-response.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { InvitationService } from './services/invitation.service';
import { ProfileService } from './services/profile.service';

@Controller()
export class ProfileController {
  constructor(
    private readonly profile: ProfileService,
    private readonly invitations: InvitationService,
  ) {}

  @Authorize('profile.update')
  @Patch('me/preferences')
  update(
    @CurrentActor() actor: Actor,
    @Body() body: UpdateProfileDto,
  ): Promise<MeResponse> {
    return this.profile.update(actor.id, body);
  }

  @Authorize('user.invite')
  @Post('users/:id/invitation')
  @HttpCode(204)
  async resendInvitation(
    @CurrentActor() actor: Actor,
    @Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string,
  ): Promise<void> {
    await this.invitations.resend(actor, id);
  }
}
