import type { ClientEntity } from '../entities/client.entity';

export class ClientResponse {
  id!: string;
  cnpj!: string;
  legalName!: string;
  tradeName!: string;
  city!: string | null;
  emailDomain!: string;
  since!: string;
  active!: boolean;
  version!: number;

  static from(client: ClientEntity): ClientResponse {
    const response = new ClientResponse();
    response.id = client.id;
    response.cnpj = client.cnpj;
    response.legalName = client.legalName;
    response.tradeName = client.tradeName;
    response.city = client.city;
    response.emailDomain = client.emailDomain;
    response.since = client.since;
    response.active = client.active;
    response.version = client.version;
    return response;
  }
}
