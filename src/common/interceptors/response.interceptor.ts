import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { config } from '../config';
import { METRICS_PATH } from '../../shared/constants/route.constants';
import { formatLocal } from '../../shared/utils/time';

@Injectable()
export class ResponseInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    // Prometheus needs the raw text body.
    if (http.getRequest<Request>().path === METRICS_PATH) return next.handle();
    const response: Response = http.getResponse<Response>();
    return next.handle().pipe(
      map((data: unknown) => ({
        success: true,
        statusCode: response.statusCode,
        message: 'Success',
        data,
        timestamp: formatLocal(Date.now(), config.appTimezone),
      })),
    );
  }
}
