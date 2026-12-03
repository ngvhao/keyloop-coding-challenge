import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { config } from '../config';
import { AppException } from '../errors';
import type { ErrorCode, HttpErrorBody } from '../../shared/types/error.types';
import { formatLocal } from '../../shared/utils/time';

function codeFor(exception: unknown, status: number): ErrorCode {
  if (exception instanceof AppException) return exception.code;
  if (status === 400) return 'VALIDATION_ERROR';
  if (status === 404) return 'NOT_FOUND';
  return 'INTERNAL_ERROR';
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const isHttp = exception instanceof HttpException;
    const status = isHttp
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    let message: string | string[] = 'Internal server error';
    if (isHttp) {
      const res = exception.getResponse();
      message =
        typeof res === 'string'
          ? res
          : ((res as HttpErrorBody).message ?? message);
    }

    if (status >= 500) {
      this.logger.error(
        `${status} ${request.method} ${request.originalUrl}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    response.status(status).json({
      success: false,
      statusCode: status,
      code: codeFor(exception, status),
      message,
      path: request.originalUrl,
      timestamp: formatLocal(Date.now(), config.appTimezone),
    });
  }
}
