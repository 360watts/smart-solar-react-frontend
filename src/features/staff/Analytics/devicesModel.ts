// Pure helpers for the Devices tab: status per row, the window strip and the summary tiles.
import type { DeviceRow } from './tabs/DevicesTab';

export type Tone = 'good' | 'warning' | 'bad' | 'none';
export interface Status { tone: Tone; label: string; rank: number }

/** One status per device, worst first (rank 0 = problem). Plugs switched off after use are normal, not failures. */
export function deviceStatus(r: DeviceRow): Status {
  if (r.silent_since && r.silent_state === 'switched off after use') return { tone: 'none', label: 'Off after use', rank: 3 };
  if (r.silent_since) return { tone: 'bad', label: 'Silent', rank: 0 };
  // plugs are powered off between uses, so low coverage is normal for them
  if (r.kind !== 'plug' && r.coverage_pct < 75) return { tone: 'warning', label: 'Gaps', rank: 1 };
  if ((r.reboots ?? 0) >= 3) return { tone: 'warning', label: `${r.reboots} restarts`, rank: 1 };
  if (r.incidents?.open) return { tone: 'warning', label: 'Open incident', rank: 1 };
  return { tone: 'good', label: 'Online', rank: 2 };
}

/** The window as hourly cells, oldest first: share of 5-min slots with data (0–100). Capped at `max` cells by merging. */
export function windowStrip(heatmap: { day: string; hours: number[] }[], max = 96): number[] {
  const cells = heatmap.flatMap(d => d.hours);
  if (cells.length <= max) return cells;
  const per = Math.ceil(cells.length / max);
  const out: number[] = [];
  for (let i = 0; i < cells.length; i += per) {
    const chunk = cells.slice(i, i + per);
    out.push(Math.round(chunk.reduce((a, b) => a + b, 0) / chunk.length));
  }
  return out;
}

export interface Summary {
  total: number; reporting: number; offAfterUse: number; silent: number; attention: number;
  avgCoverage: number | null; longestGap: { min: number; name: string } | null; restarts: number; openIncidents: number;
}

export function summarise(rows: DeviceRow[]): Summary {
  const st = rows.map(deviceStatus);
  const gear = rows.filter(r => r.kind !== 'plug');
  const gap = gear.reduce<{ min: number; name: string } | null>(
    (best, r) => (!best || r.longest_gap_min > best.min ? { min: r.longest_gap_min, name: r.name } : best), null);
  return {
    total: rows.length,
    reporting: rows.filter(r => !r.silent_since).length,
    offAfterUse: st.filter(s => s.label === 'Off after use').length,
    silent: st.filter(s => s.label === 'Silent').length,
    attention: st.filter(s => s.rank <= 1).length,
    // gateways and meters only: plugs are powered off between uses, so their coverage is low by design
    avgCoverage: gear.length ? Math.round((gear.reduce((a, r) => a + r.coverage_pct, 0) / gear.length) * 10) / 10 : null,
    longestGap: gap,
    restarts: rows.reduce((a, r) => a + (r.reboots ?? 0), 0),
    openIncidents: rows.reduce((a, r) => a + (r.incidents?.open ?? 0), 0),
  };
}
