import type { Role, Side } from '@domain';
import type { MfaStatusResponse } from './mfa.dto';
import type {
  NotificationPreferences,
  UserEntity,
} from '../entities/user.entity';

export class MeClient {
  id!: string;
  tradeName!: string;
  /** Only e-mails of this domain may be registered for the company (spec RN-CAD-03). */
  emailDomain!: string;
}

/** The signed-in person (spec 8.3 `GET /auth/me`). Never carries hashes or tokens. */
export class MeResponse {
  id!: string;
  side!: Side;
  role!: Role;
  name!: string;
  email!: string;
  phone!: string | null;
  professionalRegistration!: string | null;
  canAddPeople!: boolean;
  notificationPreferences!: NotificationPreferences;
  client!: MeClient | null;
  /** The state of the second factor (spec SEG-16). */
  mfa!: MfaStatusResponse;

  static from(
    user: UserEntity,
    client: MeClient | null,
    mfa: MfaStatusResponse,
  ): MeResponse {
    const response = new MeResponse();
    response.id = user.id;
    response.side = user.side;
    response.role = user.role;
    response.name = user.name;
    response.email = user.email;
    response.phone = user.phone;
    response.professionalRegistration = user.professionalRegistration;
    response.canAddPeople = user.canAddPeople;
    response.notificationPreferences = user.notificationPreferences;
    response.client = client;
    response.mfa = mfa;
    return response;
  }
}
