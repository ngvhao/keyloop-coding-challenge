export const config = {
  port: Number(process.env.PORT ?? 3000),
  // getter: e2e tests set DATABASE_URL after this module is first imported
  get databaseUrl() {
    return (
      process.env.DATABASE_URL ??
      'postgres://scheduler:scheduler@localhost:5432/scheduler'
    );
  },
  appTimezone: process.env.APP_TIMEZONE ?? 'Asia/Ho_Chi_Minh',
  logLevel: process.env.LOG_LEVEL ?? 'info',
};
