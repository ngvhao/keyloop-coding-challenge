export const config = {
  port: Number(process.env.PORT ?? 3000),
  databaseUrl:
    process.env.DATABASE_URL ??
    'postgres://scheduler:scheduler@localhost:5432/scheduler',
  appTimezone: process.env.APP_TIMEZONE ?? 'Asia/Ho_Chi_Minh',
  logLevel: process.env.LOG_LEVEL ?? 'info',
};
