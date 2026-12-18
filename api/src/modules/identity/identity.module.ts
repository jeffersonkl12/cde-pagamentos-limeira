import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthController } from './auth.controller';
import { AuthGuard } from './auth.guard';
import { UserEntity } from './entities/user.entity';
import { ProfileController } from './profile.controller';
import { AuthService } from './services/auth.service';
import { BootstrapService } from './services/bootstrap.service';
import { InvitationService } from './services/invitation.service';
import { MfaCipher } from './services/mfa-cipher.service';
import { MfaService } from './services/mfa.service';
import { PasswordHasher } from './services/password-hasher.service';
import { ProfileService } from './services/profile.service';
import { RateLimiter } from './services/rate-limiter.service';
import { SessionService } from './services/session.service';

@Module({
  imports: [TypeOrmModule.forFeature([UserEntity])],
  controllers: [AuthController, ProfileController],
  providers: [
    AuthService,
    BootstrapService,
    InvitationService,
    MfaCipher,
    MfaService,
    PasswordHasher,
    ProfileService,
    RateLimiter,
    SessionService,
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
  exports: [InvitationService, RateLimiter, SessionService, TypeOrmModule],
})
export class IdentityModule {}
