import type { Config } from 'jest';

const config: Config = {
  rootDir: '.',
  roots: ['<rootDir>/test/integration', '<rootDir>/test/e2e'],
  moduleFileExtensions: ['js', 'json', 'ts'],
  testRegex: '(int|e2e)-spec\\.ts$',
  transform: { '^.+\\.ts$': 'ts-jest' },
  setupFiles: ['<rootDir>/test/setup/silent-logs.ts'],
  testEnvironment: 'node',
  maxWorkers: 1, // runInBand: tests share one Postgres container
  testTimeout: 120000,
};

export default config;
