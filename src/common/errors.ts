import { HttpException } from '@nestjs/common';
import type { ErrorCode } from '../shared/types/error.types';

export class AppException extends HttpException {
  constructor(
    public readonly code: ErrorCode,
    status: number,
    message: string,
  ) {
    super(message, status);
  }
}
