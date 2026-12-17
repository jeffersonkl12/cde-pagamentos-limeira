import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppConfig } from '@config';
import { BootstrapService } from '@identity';
import { writeHeaders } from './create-test-app';
import { httpServer } from './http-server';
import { bodyOf, text } from './json';

export type Agent = ReturnType<typeof request.agent>;

export const STRONG_PASSWORD = 'Senha-Segura-2026';

const CNPJ_BASE_LENGTH = 12;
const FIRST_CHAR_CODE = 48;
const MODULUS = 11;
const MAX_WEIGHT = 9;

function checkDigit(value: string, length: number): number {
  let sum = 0;
  let weight = 2;
  for (let index = length - 1; index >= 0; index -= 1) {
    sum += (value.charCodeAt(index) - FIRST_CHAR_CODE) * weight;
    weight = weight === MAX_WEIGHT ? 2 : weight + 1;
  }
  const remainder = sum % MODULUS;
  return remainder < 2 ? 0 : MODULUS - remainder;
}

/** A valid CNPJ for the given 12-character base (digits and upper-case letters). */
export function cnpjFrom(base: string): string {
  const padded = base
    .toUpperCase()
    .padStart(CNPJ_BASE_LENGTH, '0')
    .slice(-CNPJ_BASE_LENGTH);
  const first = checkDigit(padded, CNPJ_BASE_LENGTH);
  const second = checkDigit(`${padded}${first}`, CNPJ_BASE_LENGTH + 1);
  return `${padded}${first}${second}`;
}

let counter = 0;
/** A short token that is unique within the test run, for e-mails, names and domains. */
export function unique(): string {
  counter += 1;
  return `${Date.now().toString(36)}${counter.toString(36)}`;
}

/** Helpers that drive the API like a person would. Every call goes through HTTP, except reading the "mailbox". */
export class World {
  readonly origin: string;
  readonly companyDomain: string;
  private readonly dataSource: DataSource;

  constructor(private readonly app: NestExpressApplication) {
    const config = app.get(AppConfig);
    this.origin = config.publicOrigin;
    this.companyDomain = config.companyEmailDomain;
    this.dataSource = app.get(DataSource);
  }

  /** A browser: keeps cookies and sends the headers every write needs. */
  browser(): Agent {
    return request.agent(httpServer(this.app)).set(writeHeaders(this.origin));
  }

  /** The invitation token of the most recent e-mail queued for an address. */
  async invitationTokenFor(email: string): Promise<string> {
    const rows: { token: string }[] = await this.dataSource.query(
      `SELECT payload->>'token' AS token FROM outbox
        WHERE kind = 'invitation.email' AND payload->>'to' = $1
        ORDER BY id DESC LIMIT 1`,
      [email.toLowerCase()],
    );
    const token = rows[0]?.token;
    if (token === undefined) {
      throw new Error(`No invitation queued for ${email}`);
    }
    return token;
  }

  /** Clears the attempt counters so a test is not affected by earlier ones. */
  async resetRateLimits(): Promise<void> {
    await this.dataSource.query('DELETE FROM rate_limit_hits');
  }

  async signInWithInvitation(
    agent: Agent,
    email: string,
    password = STRONG_PASSWORD,
  ): Promise<void> {
    const token = await this.invitationTokenFor(email);
    await agent
      .post('/api/v1/auth/password')
      .send({ token, password })
      .expect(200);
  }

  /** A signed-in Limeira master, created the way the operator would (CLI), then through the invitation. */
  async limeiraMaster(): Promise<{ agent: Agent; email: string }> {
    const email = `master-${unique()}@${this.companyDomain}`;
    await this.app
      .get(BootstrapService)
      .createMaster(`Master ${unique()}`, email);
    const agent = this.browser();
    await this.signInWithInvitation(agent, email);
    return { agent, email };
  }

  /** Registers a Limeira person through the API and signs them in. */
  async limeiraPerson(
    master: Agent,
    role: 'master' | 'manager' | 'staff',
    canAddPeople = false,
  ): Promise<{ agent: Agent; email: string; id: string }> {
    const email = `${role}-${unique()}@${this.companyDomain}`;
    const created = await master
      .post('/api/v1/staff')
      .send({ name: `Person ${unique()}`, email, role, canAddPeople })
      .expect(201);
    const agent = this.browser();
    await this.signInWithInvitation(agent, email);
    return { agent, email, id: text(bodyOf(created).id) };
  }

  /** Registers a client company and returns its id and domain. */
  async client(master: Agent): Promise<{ id: string; domain: string }> {
    const tag = unique();
    const domain = `${tag}.example.com.br`;
    const created = await master
      .post('/api/v1/clients')
      .send({
        cnpj: cnpjFrom(tag.replace(/[^0-9a-z]/g, '').toUpperCase()),
        legalName: `Empresa ${tag} Ltda`,
        tradeName: `Empresa ${tag}`,
        emailDomain: domain,
      })
      .expect((res) => {
        if (res.status !== 201) {
          throw new Error(`client create failed: ${JSON.stringify(res.body)}`);
        }
      });
    return { id: text(bodyOf(created).id), domain };
  }

  /** Registers a person of a client through the API and signs them in. */
  async clientPerson(
    creator: Agent,
    client: { id: string; domain: string },
    role: 'master' | 'manager' | 'finance' | 'staff',
    canAddPeople = false,
  ): Promise<{ agent: Agent; email: string; id: string }> {
    const email = `${role}-${unique()}@${client.domain}`;
    const created = await creator
      .post(`/api/v1/clients/${client.id}/people`)
      .send({ name: `Person ${unique()}`, email, role, canAddPeople })
      .expect(201);
    const agent = this.browser();
    await this.signInWithInvitation(agent, email);
    return { agent, email, id: text(bodyOf(created).id) };
  }
}
