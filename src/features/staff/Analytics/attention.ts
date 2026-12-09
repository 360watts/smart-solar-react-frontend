// Pure: what needs a look in the chosen window, from the same data the Devices and Electrical tabs show.
import type { DeviceRow } from './tabs/DevicesTab';
import type { GridReport } from './tabs/GridSection';

export interface Item { tone: 'bad' | 'warning' | 'info'; text: string; row?: DeviceRow }
type Check = { type: string; severity: string; text: string };
export interface ElectricalLike {
  meters: { name: string; checks: Check[] }[];
  gateway?: { checks: Check[] } | null;
  grid?: GridReport | null;
}

const NEAR_TRIP_V = 5;     // same "near" as the grid section
const RANK = { bad: 0, warning: 1, info: 2 } as const;

export function attentionItems(rows: DeviceRow[] | null, elec: ElectricalLike | null, ago: (iso: string) => string): Item[] {
  const out: Item[] = [];
  for (const r of rows ?? []) {
    if (r.silent_since && r.silent_state === 'switched off after use') {
      // plugs are powered off between uses (owner): normal, but worth knowing
      out.push({ tone: 'info', text: `${r.name} off since ${ago(r.silent_since)} (switched off after use)`, row: r });
    } else if (r.silent_since) {
      out.push({ tone: 'bad', text: `${r.name} silent since ${ago(r.silent_since)}${r.silent_state === 'dropped while in use' ? ' (dropped while in use)' : ''}`, row: r });
    }
    else if (r.kind !== 'plug' && r.coverage_pct < 75) out.push({ tone: 'warning', text: `${r.name} sent ${r.coverage_pct}% of expected data`, row: r });
    if ((r.reboots ?? 0) >= 3) out.push({ tone: 'warning', text: `${r.name} restarted ${r.reboots} times`, row: r });
    if (r.incidents?.open) out.push({ tone: 'warning', text: `${r.name}: ${r.incidents.open} open incident${r.incidents.open > 1 ? 's' : ''}`, row: r });
  }
  const checks = [...(elec?.meters ?? []).flatMap(m => m.checks.map(c => ({ ...c, who: m.name }))),
                  ...(elec?.gateway?.checks ?? []).map(c => ({ ...c, who: 'Inverter' }))];
  for (const c of checks) {
    if (c.severity === 'bad' || c.severity === 'critical' || c.severity === 'warning' || c.severity === 'warn') {
      out.push({ tone: c.severity === 'bad' || c.severity === 'critical' ? 'bad' : 'warning', text: `${c.who}: ${c.text}` });
    }
  }
  const g = elec?.grid;
  if (g) {
    for (const [p, s] of Object.entries(g.trip.phases)) {
      if (s.margin_v != null && s.margin_v < NEAR_TRIP_V) {
        out.push({ tone: s.margin_v < 2 ? 'bad' : 'warning', text: `${p.toUpperCase()} came within ${s.margin_v.toFixed(1)} V of the inverter's trip limit` });
      }
    }
    if (g.disconnects.count) out.push({ tone: 'bad', text: `Inverter disconnected from the grid ${g.disconnects.count} time${g.disconnects.count > 1 ? 's' : ''}` });
    if (g.cuts.count) out.push({ tone: 'info', text: `${g.cuts.count} power cut${g.cuts.count > 1 ? 's' : ''}, ${g.cuts.total_min} min in total (longest ${g.cuts.longest_min} min)` });
  }
  return out.sort((a, b) => RANK[a.tone] - RANK[b.tone]);
}
