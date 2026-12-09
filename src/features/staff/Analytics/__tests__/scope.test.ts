// Scenarios: docs/test-scenarios/technical-analytics-page.md (AP1–AP4, AP17)
import { coverageTone, fmtMinutes, silentRange, windowRange } from '../scope';

const NOW = new Date('2026-12-09T06:00:00Z');
const DAY = 86_400_000;

describe('windowRange', () => {
  it('AP1 preset windows end now', () => {
    for (const [win, days] of [['24h', 1], ['7d', 7], ['30d', 30]] as const) {
      const r = windowRange(win, '', '', NOW)!;
      expect(r.end).toEqual(NOW);
      expect(NOW.getTime() - r.start.getTime()).toBe(days * DAY);
    }
  });

  it('AP2 invalid custom ranges give null', () => {
    expect(windowRange('custom', '', '2026-12-08', NOW)).toBeNull();
    expect(windowRange('custom', '2026-12-08', '2026-12-01', NOW)).toBeNull();
    expect(windowRange('custom', '2026-10-01', '2026-12-08', NOW)).toBeNull();
    const ok = windowRange('custom', '2026-12-01', '2026-12-07', NOW)!;
    expect(ok.end.getTime()).toBeGreaterThan(ok.start.getTime());
  });
});

it('AP3 fmtMinutes', () => {
  expect(fmtMinutes(45)).toBe('45 min');
  expect(fmtMinutes(125)).toBe('2 h 5 min');
  expect(fmtMinutes(3000)).toBe('2 d');
});

it('AP4 coverageTone', () => {
  expect([99, 80, 10, null].map(coverageTone)).toEqual(['good', 'warn', 'bad', 'none']);
});

it('AP17 silent device: window of the same length ending at its last reading', () => {
  const last = '2026-12-03T04:51:00Z';
  const win = { start: new Date('2026-12-08T00:00:00Z'), end: new Date('2026-12-09T00:00:00Z') };
  const r = silentRange(win, last)!;
  expect(r.end.toISOString()).toBe('2026-12-03T04:51:00.000Z');
  expect(r.start.toISOString()).toBe('2026-12-02T04:51:00.000Z');
  expect(silentRange(win, null)).toBeNull();
});
