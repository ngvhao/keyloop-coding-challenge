import { Logger } from '@nestjs/common';

process.env.LOG_LEVEL = 'silent';
// Quiet Nest's default logger for suites that build no pino logger.
Logger.overrideLogger(false);
