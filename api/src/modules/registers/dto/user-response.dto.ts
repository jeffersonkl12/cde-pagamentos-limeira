import type { Role, Side } from '@domain';
import type { UserEntity } from '@identity';

/** A person as the registers show them. Never carries hashes or tokens. */
export class UserResponse {
  id!: string;
  side!: Side;
  clientId!: string | null;
  name!: string;
  email!: string;
  phone!: string | null;
  role!: Role;
  active!: boolean;
  canAddPeople!: boolean;
  professionalRegistration!: string | null;
  /** Whether the person has already created a password. */
  hasPassword!: boolean;
  /** Whether an invitation link is waiting to be used. */
  invitationPending!: boolean;
  version!: number;

  static from(user: UserEntity): UserResponse {
    const response = new UserResponse();
    response.id = user.id;
    response.side = user.side;
    response.clientId = user.clientId;
    response.name = user.name;
    response.email = user.email;
    response.phone = user.phone;
    response.role = user.role;
    response.active = user.active;
    response.canAddPeople = user.canAddPeople;
    response.professionalRegistration = user.professionalRegistration;
    response.hasPassword = user.passwordHash !== null;
    response.invitationPending = user.invitationHash !== null;
    response.version = user.version;
    return response;
  }
}
