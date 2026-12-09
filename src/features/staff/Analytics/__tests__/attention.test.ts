import { attentionItems } from '../attention';

const row = (over: object) => ({ key: 'k', kind: 'meter', id: 1, name: 'Meter 47', serial: 's', model: null, firmware: null,
  site_id: 'x', online: true, basis_note: null, coverage_pct: 100, longest_gap_min: 0, samples_per_bucket: 1, heatmap: [],
  lag_s: null, interval_s: null, last_reading_at: null, ...over }) as any;

test('silent, low coverage, near trip and cuts become ranked items', () => {
  const grid = { trip: { phases: { l1: { margin_v: 12 }, l2: { margin_v: 2.3 }, l3: { margin_v: null } } },
                 disconnects: { count: 0 }, cuts: { count: 4, total_min: 43, longest_min: 19 } } as any;
  const items = attentionItems(
    [row({ name: 'AC 2', silent_since: '2026-12-03T04:51:00Z', silent_state: 'dropped while in use' }), row({ coverage_pct: 60 }),
     row({ name: 'Geyser 2', kind: 'plug', silent_since: '2026-12-03T04:51:00Z', silent_state: 'switched off after use' }), row({ name: 'Fridge' })],
    { meters: [{ name: 'Meter 47', checks: [{ type: 'ok', severity: 'good', text: 'fine' }] }], grid },
    () => '6 days ago');
  expect(items.map(i => [i.tone, i.text])).toEqual([
    ['bad', 'AC 2 silent since 6 days ago (dropped while in use)'],
    ['warning', 'Meter 47 sent 60% of expected data'],
    ['warning', "L2 came within 2.3 V of the inverter's trip limit"],
    ['info', 'Geyser 2 off since 6 days ago (switched off after use)'],
    ['info', '4 power cuts, 43 min in total (longest 19 min)'],
  ]);
  expect(items[0].row?.name).toBe('AC 2');
});

test('nothing to report gives no items', () => {
  expect(attentionItems([row({})], null, () => '')).toEqual([]);
});
