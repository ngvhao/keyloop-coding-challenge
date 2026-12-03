import {
  formatLocal,
  localDayOf,
  parseIsoWithOffset,
  windowOn,
} from '../../src/shared/utils/time';

const Z = 'Asia/Ho_Chi_Minh';

it('parseIsoWithOffset rejects missing offset', () => {
  expect(parseIsoWithOffset('2027-03-01T08:00:00')).toBeNull();
  expect(parseIsoWithOffset('not a date')).toBeNull();
  expect(parseIsoWithOffset('2027-03-01T08:00:00+07:00')).toBe(
    Date.parse('2027-03-01T01:00:00Z'),
  );
  expect(parseIsoWithOffset('2027-03-01T01:00:00Z')).toBe(
    Date.parse('2027-03-01T01:00:00Z'),
  );
});

it('localDayOf uses VN date across UTC midnight', () => {
  expect(localDayOf(Date.parse('2027-03-01T23:30:00Z'), Z)).toEqual({
    date: '2027-03-02',
    isoWeekday: 2,
  });
});

it('windowOn builds VN-local window', () => {
  expect(windowOn('2027-03-01', '08:00', '17:00', Z)).toEqual({
    start: Date.parse('2027-03-01T01:00:00Z'),
    end: Date.parse('2027-03-01T10:00:00Z'),
  });
});

it('formatLocal renders +07:00', () => {
  expect(formatLocal(Date.parse('2027-03-01T01:00:00Z'), Z)).toBe(
    '2027-03-01T08:00:00.000+07:00',
  );
});

it('results do not depend on host TZ', () => {
  const run = () => [
    localDayOf(Date.parse('2027-03-01T23:30:00Z'), Z),
    windowOn('2027-03-01', '08:00', '17:00', Z),
    formatLocal(0, Z),
  ];
  const original = process.env.TZ;
  let a: unknown, b: unknown, c: unknown;
  try {
    process.env.TZ = 'UTC';
    a = run();
    process.env.TZ = 'Asia/Ho_Chi_Minh';
    b = run();
    process.env.TZ = 'America/New_York';
    c = run();
  } finally {
    if (original === undefined) delete process.env.TZ;
    else process.env.TZ = original;
  }
  expect(b).toEqual(a);
  expect(c).toEqual(a);
});
