import type { DesignerEntity } from '../entities/designer.entity';

export class DesignerResponse {
  id!: string;
  name!: string;
  training!: string;
  registration!: string;
  email!: string | null;
  active!: boolean;
  version!: number;

  static from(designer: DesignerEntity): DesignerResponse {
    const response = new DesignerResponse();
    response.id = designer.id;
    response.name = designer.name;
    response.training = designer.training;
    response.registration = designer.registration;
    response.email = designer.email;
    response.active = designer.active;
    response.version = designer.version;
    return response;
  }
}
