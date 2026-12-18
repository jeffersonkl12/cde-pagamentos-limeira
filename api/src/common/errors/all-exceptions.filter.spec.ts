import {
  Controller,
  Get,
  HttpException,
  INestApplication,
  Logger,
} from '@nestjs/common';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { httpServer } from '../../../test/support/http-server';
import { AllExceptionsFilter } from './all-exceptions.filter';
import { DomainError } from './domain-error';

@Controller()
class ThrowingController {
  @Get('domain')
  domain(): never {
    throw new DomainError('conflict', {
      rule: 'RN-APR-04',
      details: { phase: 'basic' },
    });
  }

  @Get('http')
  http(): never {
    throw new HttpException('hidden', 401);
  }

  @Get('unexpected')
  unexpected(): never {
    throw new Error('relation "usuarios" does not exist');
  }
}

async function createApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    controllers: [ThrowingController],
  }).compile();
  const app = moduleRef.createNestApplication({ logger: false });
  app.useGlobalFilters(new AllExceptionsFilter());
  await app.init();
  return app;
}

describe('AllExceptionsFilter', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('serialises a DomainError with code, rule, message and details', async () => {
    const response = await request(httpServer(app)).get('/domain');

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      error: {
        code: 'conflict',
        rule: 'RN-APR-04',
        message: 'A operação não é permitida no estado atual.',
        details: { phase: 'basic' },
      },
    });
  });

  it('maps framework HTTP exceptions to catalog codes and text', async () => {
    const response = await request(httpServer(app)).get('/http');

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: {
        code: 'unauthenticated',
        message: 'É necessário entrar para continuar.',
      },
    });
  });

  it('never leaks the message or stack of an unexpected error', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    const response = await request(httpServer(app)).get('/unexpected');

    expect(response.status).toBe(500);
    expect(JSON.stringify(response.body)).not.toContain('usuarios');
    expect(response.body).toMatchObject({ error: { code: 'internal_error' } });
  });

  it('closes the connection instead of writing JSON when the headers were already sent', () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const status = jest.fn();
    const json = jest.fn();
    const destroy = jest.fn();
    const host = new ExecutionContextHost([
      { method: 'GET', path: '/download' },
      { headersSent: true, getHeader: () => undefined, status, json, destroy },
    ]);

    new AllExceptionsFilter().catch(new Error('stream failed'), host);

    expect(destroy).toHaveBeenCalledTimes(1);
    expect(status).not.toHaveBeenCalled();
    expect(json).not.toHaveBeenCalled();
  });
});
