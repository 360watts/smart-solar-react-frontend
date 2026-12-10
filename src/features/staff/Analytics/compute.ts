// Pure helpers for the gateway drill-down's live energy flow.
import type { TelemetryRow } from './types';

export function pvKwFromRow(r: TelemetryRow): number {
  const pv = (Number(r.pv1_power_w ?? 0) + Number(r.pv2_power_w ?? 0)
    + Number(r.pv3_power_w ?? 0) + Number(r.pv4_power_w ?? 0)) / 1000;
  if (pv > 0) return pv;
  // Fallback when PV strings are missing (standby-zeroed, night, etc.): inv_total_power_w
  // is the real AC total; ac_output_power_w is phase-L1-only.
  const inv = Number(r.inv_total_power_w ?? 0);
  const ac = Number(r.ac_output_power_w ?? 0);
  return (inv > 0 ? inv : ac) / 1000;
}

export interface LiveFlow {
  pvKw: number | null;
  loadKw: number | null;
  gridKw: number | null;
  battKw: number | null;
  battSoc: number | null;
  ts: string | null;
}

/** The flow diagram is an instantaneous reading, so it comes from the single newest row.
 *  Sign convention (as SiteDataPanel/EnergyFlow): grid < 0 = export, battery < 0 = charging. */
export function latestFlowFromRow(row: TelemetryRow | undefined): LiveFlow {
  if (!row) return { pvKw: null, loadKw: null, gridKw: null, battKw: null, battSoc: null, ts: null };
  return {
    pvKw: pvKwFromRow(row),
    loadKw: row.load_power_w != null ? Number(row.load_power_w) / 1000 : null,
    gridKw: row.grid_power_w != null ? Number(row.grid_power_w) / 1000 : null,
    battKw: row.battery_power_w != null ? Number(row.battery_power_w) / 1000 : null,
    battSoc: row.battery_soc_percent ?? null,
    ts: row.timestamp,
  };
}
