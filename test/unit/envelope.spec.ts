import {
  Controller,
  Get,
  INestApplication,
  Post,
  Body,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { IsInt } from 'class-validator';
import type { Server } from 'http';
import request from 'supertest';
import { AppException } from '../../src/common/errors';
import { HttpExceptionFilter } from '../../src/common/filters/http-exception.filter';
import { ResponseInterceptor } from '../../src/common/interceptors/response.interceptor';

class Dto {
  @IsInt() n!: number;
}

@Controller()
class TestController {
  @Get('ok') ok() {
    return { a: 1 };
  }
  @Get('app-error') appError() {
    throw new AppException('NO_CAPACITY', 409, 'full');
  }
  @Get('boom') boom() {
    throw new Error('x');
  }
  @Post('validate') validate(@Body() dto: Dto) {
    return { n: dto.n };
  }
  @Get('metrics') metrics() {
    return 'm 1';
  }
}

type Body = { timestamp: string; code: string; message: unknown };
const http = (app: INestApplication) => request(app.getHttpServer() as Server);

describe('envelope', () => {
  let app: INestApplication;
  beforeAll(async () => {
    const mod = await Test.createTestingModule({
      controllers: [TestController],
    }).compile();
    app = mod.createNestApplication({ logger: false });
    app.useGlobalInterceptors(new ResponseInterceptor());
    app.useGlobalFilters(new HttpExceptionFilter());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });
  afterAll(() => app.close());

  it('wraps success', async () => {
    const res = await http(app).get('/ok').expect(200);
    expect(res.body).toMatchObject({
      success: true,
      statusCode: 200,
      message: 'Success',
      data: { a: 1 },
    });
    expect((res.body as Body).timestamp).toMatch(/\+07:00$/);
  });

  it('maps AppException', async () => {
    const res = await http(app).get('/app-error').expect(409);
    expect(res.body).toMatchObject({
      success: false,
      statusCode: 409,
      code: 'NO_CAPACITY',
      message: 'full',
      path: '/app-error',
    });
    expect((res.body as Body).timestamp).toMatch(/\+07:00$/);
  });

  it('hides unknown errors', async () => {
    const res = await http(app).get('/boom').expect(500);
    expect(res.body).toMatchObject({
      code: 'INTERNAL_ERROR',
      message: 'Internal server error',
    });
    expect(JSON.stringify(res.body)).not.toContain('at ');
  });

  it('maps validation errors', async () => {
    const res = await http(app).post('/validate').send({ n: 'x' }).expect(400);
    expect((res.body as Body).code).toBe('VALIDATION_ERROR');
    expect(Array.isArray((res.body as Body).message)).toBe(true);
  });

  it('maps unknown route to NOT_FOUND', async () => {
    const res = await http(app).get('/nope').expect(404);
    expect((res.body as Body).code).toBe('NOT_FOUND');
  });

  it('does not wrap /metrics', async () => {
    const res = await http(app).get('/metrics').expect(200);
    expect(res.text).toBe('m 1');
  });
});
