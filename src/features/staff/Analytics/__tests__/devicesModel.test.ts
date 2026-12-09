import { deviceStatus, summarise, windowStrip } from '../devicesModel';
import { silenceHours } from '../tabs/SilentBlocks';
import { vsPrev } from '../tabs/EnergyTab';

const row = (o: any) => ({ key: o.name, kind: 'gateway', id: 1, name: 'x', serial: 's', model: null, firmware: null, site_id: 'a', online: true,
  basis_note: null, coverage_pct: 100, longest_gap_min: 0, samples_per_bucket: 1, heatmap: [], lag_s: 1, interval_s: 5, last_reading_at: null, ...o });

describe('devicesModel', () => {
  it('a plug off after use is normal; a low-coverage plug is not flagged; silent is a problem', () => {
    expect(deviceStatus(row({ kind: 'plug', silent_since: 't', silent_state: 'switched off after use' })).label).toBe('Off after use');
    expect(deviceStatus(row({ kind: 'plug', coverage_pct: 9 })).label).toBe('Online');
    expect(deviceStatus(row({ coverage_pct: 33 })).label).toBe('Gaps');
    expect(deviceStatus(row({ silent_since: 't' })).tone).toBe('bad');
  });
  it('summary averages coverage over gateways and meters only', () => {
    const s = summarise([row({ name: 'g', coverage_pct: 100, longest_gap_min: 47 }), row({ name: 'm', kind: 'meter', coverage_pct: 34 }), row({ kind: 'plug', coverage_pct: 5, longest_gap_min: 900 })]);
    expect(s.avgCoverage).toBe(67);
    expect(s.longestGap).toEqual({ min: 47, name: 'g' });
  });
  it('strip merges cells past the cap', () => {
    expect(windowStrip([{ day: 'd', hours: [100, 0, 50, 50] }], 2)).toEqual([50, 50]);
  });
  it('silences are counted by IST start hour', () => {
    const h = silenceHours([{ start: '2026-12-01T04:00:00Z', back: null, minutes: 20, state_before: 'dropped while in use' }]);
    expect(h[9]).toEqual({ all: 1, inUse: 1 });
  });
  it('vsPrev', () => {
    expect(vsPrev(110, 100)).toBe('+10% vs previous');
    expect(vsPrev(1, 0)).toBeUndefined();
  });
});
