import pino from 'pino';
import { Writable } from 'node:stream';
import { LOG_REDACT_PATHS } from '../../src/shared/constants/logging.constants';

describe('log redaction', () => {
  it('masks notes and authorization but keeps the rest of the body', () => {
    const lines: string[] = [];
    const sink = new Writable({
      write(chunk: Buffer, _enc, done) {
        lines.push(chunk.toString());
        done();
      },
    });
    pino({ redact: LOG_REDACT_PATHS }, sink).info({
      req: {
        headers: { authorization: 'Bearer secret' },
        body: { vehicleId: 'v-1', notes: 'call me on 0900000000' },
      },
    });

    const logged = JSON.parse(lines[0]) as {
      req: { headers: { authorization: string }; body: Record<string, string> };
    };
    expect(logged.req.body.vehicleId).toBe('v-1');
    expect(logged.req.body.notes).toBe('[Redacted]');
    expect(logged.req.headers.authorization).toBe('[Redacted]');
    expect(lines[0]).not.toContain('0900000000');
  });
});
