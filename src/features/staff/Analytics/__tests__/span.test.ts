import { spanLength, spanText } from '../tabs/DeviceDrilldown';

test('a fast meter: 2,000 readings over 8 min 20 s reads as minutes', () => {
  const s = { from: '2026-12-10T08:30:00Z', to: '2026-12-10T08:38:20Z', rows: 2000 };
  expect(spanLength(s)).toBe('8 min');
  expect(spanText(s)).toMatch(/^2,000 readings, .* IST \(8 min\)$/);
});

test('under two minutes reads as seconds', () => {
  expect(spanLength({ from: '2026-12-10T08:30:00Z', to: '2026-12-10T08:30:45Z', rows: 180 })).toBe('45 s');
});
