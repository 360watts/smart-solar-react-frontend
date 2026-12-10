// Energy & inverter tab: solar, battery, inverter and forecast for the site (GET /analytics/energy/).
// Only blocks that carry data are drawn: idle PV strings are named, a constant heatsink sensor is hidden.
import React, { useEffect, useMemo, useState } from 'react';
import { Bar, Line } from 'react-chartjs-2';
import { apiService } from '../../../../services/api';
import { resolveCssVar } from '../../../../shared/lib/resolveCssVar';
import { cached } from '../fetchCache';
import { fmtDateIst, fmtStamp } from '../ist';
import { fmtMinutes, type Range, type Scope } from '../scope';
import { LoadingBlock, SectionCard, StatRow, StatTile } from '../sections/shared';
import { Notice, Table, Td, useTokens } from './ui';

interface Totals {
  days: number; pv_kwh: number | null; export_kwh: number | null; import_kwh: number | null; inverter_load_kwh: number | null;
  house_kwh: number | null; ev_kwh: number | null; grid_direct_kwh: number | null; batt_charge_kwh: number | null;
  batt_discharge_kwh: number | null; used_on_site_pct: number | null; yield_kwh_per_kwp_day: number | null;
}
export interface EnergyData {
  totals: Totals; previous: Totals;
  strings: { live: string[]; idle: string[]; profile: ({ hour: number } & Record<string, number | null>)[]; peak_w: Record<string, number | null>;
             midday_v: Record<string, number | null>; mismatch?: { strong: string; weak: string; pct: number | null } };
  battery: { present: boolean; soc_days: { day: string; min: number; max: number }[]; soc_min: number | null; soc_avg: number | null;
             hours_full: number | null; temp_max: number | null; capacity_kwh: number | null; cycles: number | null;
             charge_kwh: number | null; discharge_kwh: number | null };
  inverter: { temp_max: number | null; temp_avg: number | null; dc_temp_max: number | null; rated_w: number | null; clip_min: number;
              peak_w: number | null; flags: { at: string; field: string; value: number }[]; flag_count: number; state_changes: number;
              temp_series: { t: string; max: number }[] };
  forecast: { day: string; model: string; forecast_kwh: number | null; measured_kwh: number | null; inside_pct: number | null }[];
}

const kwh = (v: number | null | undefined) => (v == null ? '—' : `${v.toFixed(1)} kWh`);
/** "+12% vs previous" when both windows have data. */
export function vsPrev(now: number | null | undefined, before: number | null | undefined): string | undefined {
  if (now == null || before == null || before === 0) return undefined;
  const d = Math.round(((now - before) / before) * 100);
  return `${d > 0 ? '+' : ''}${d}% vs previous`;
}
const STRING_COLORS = ['--primary', '--warning', '--chart-3', '--chart-4'];

export default function EnergyTab({ scope, range }: { scope: Exclude<Scope, { kind: 'plug' }>; range: Range }) {
  const tokens = useTokens();
  const [data, setData] = useState<EnergyData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const s = range.start.toISOString();
  const e = range.end.toISOString();

  useEffect(() => {
    let cancelled = false;
    setData(null); setError(null);
    const q = scope.kind === 'site' ? { siteId: scope.siteId } : { deviceId: scope.deviceId };
    cached(`energy:${JSON.stringify(q)}:${s}:${e}`, () => apiService.getAnalyticsEnergy(q, s, e))
      .then(r => { if (!cancelled) setData(r); })
      .catch(err => { if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load energy data'); });
    return () => { cancelled = true; };
  }, [scope, s, e]);

  const muted = resolveCssVar('--muted-foreground');
  const axis = { ticks: { color: muted, font: { size: 11 } }, grid: { color: resolveCssVar('--border') } };
  const stringChart = useMemo(() => data && ({
    labels: data.strings.profile.map(p => String(p.hour).padStart(2, '0')),
    datasets: data.strings.live.map((k, i) => ({
      label: k.toUpperCase(), data: data.strings.profile.map(p => p[k]), borderColor: resolveCssVar(STRING_COLORS[i] ?? '--primary') || resolveCssVar('--primary'),
      pointRadius: 0, borderWidth: 2, tension: 0.3,
    })),
  }), [data, tokens]);
  const socChart = useMemo(() => data && ({
    labels: data.battery.soc_days.map(d => fmtDateIst(d.day)),
    // floating bars: lowest to highest charge each day
    datasets: [{ label: 'Charge range %', data: data.battery.soc_days.map(d => [d.min, d.max] as [number, number]),
                 backgroundColor: resolveCssVar('--primary'), borderRadius: 4 }],
  }), [data, tokens]);
  const tempChart = useMemo(() => data && ({
    labels: data.inverter.temp_series.map(p => fmtStamp(p.t)),
    datasets: [{ label: 'Inverter °C (hourly max)', data: data.inverter.temp_series.map(p => p.max), borderColor: resolveCssVar('--warning'), pointRadius: 0, borderWidth: 1.5 }],
  }), [data, tokens]);

  if (error) return <Notice tone="bad">{error}</Notice>;
  if (!data) return <LoadingBlock height={300} />;
  const t = data.totals, p = data.previous, b = data.battery, inv = data.inverter;
  if (t.days === 0 && !data.strings.live.length) return <Notice>No inverter or daily energy data for this window.</Notice>;

  return (
    <>
      <SectionCard title="Energy in this window" subtitle={`${t.days} day${t.days === 1 ? '' : 's'} of daily totals (whole IST days the window touches)`}>
        <StatRow>
          <StatTile label="Solar" value={kwh(t.pv_kwh)} sub={t.yield_kwh_per_kwp_day == null ? vsPrev(t.pv_kwh, p.pv_kwh) : `${t.yield_kwh_per_kwp_day} kWh/kWp a day`} />
          <StatTile label="Used on site" value={t.used_on_site_pct == null ? '—' : `${t.used_on_site_pct}%`} sub={`${kwh(t.export_kwh)} exported`} />
          <StatTile label="Grid import" value={kwh(t.import_kwh)} sub={vsPrev(t.import_kwh, p.import_kwh)} />
          <StatTile label="Whole home" value={kwh(t.house_kwh)} sub={t.inverter_load_kwh == null ? undefined : `${kwh(t.inverter_load_kwh)} on the inverter side`} />
          {t.ev_kwh != null && t.ev_kwh > 0 && <StatTile label="EV charging" value={kwh(t.ev_kwh)} sub={vsPrev(t.ev_kwh, p.ev_kwh)} />}
          {b.present && <StatTile label="Battery cycles" value={b.cycles == null ? '—' : String(b.cycles)} sub={b.capacity_kwh ? `full-cycle equivalents of ${b.capacity_kwh} kWh` : undefined} />}
        </StatRow>
      </SectionCard>

      <SectionCard title="Solar strings" subtitle="Average power by hour of day (IST)">
        {data.strings.live.length === 0 ? <Notice>No string produced in this window.</Notice> : (
          <>
            <div style={{ height: 220 }}>
              <Line data={stringChart!} options={{ responsive: true, maintainAspectRatio: false, animation: false, interaction: { mode: 'index', intersect: false },
                plugins: { legend: { labels: { color: muted } } }, scales: { x: axis, y: { ...axis, title: { display: true, text: 'W', color: muted } } } }} />
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginTop: 10, fontSize: '0.84rem', color: tokens.textMuted }}>
              {data.strings.live.map(k => <span key={k}>{k.toUpperCase()}: peak {data.strings.peak_w[k] ?? '—'} W · midday {data.strings.midday_v[k] ?? '—'} V</span>)}
              {data.strings.idle.length > 0 && <span>{data.strings.idle.map(k => k.toUpperCase()).join(', ')}: no power (not connected)</span>}
              {data.strings.mismatch?.pct != null && Math.abs(data.strings.mismatch.pct) >= 5 && (
                <span style={{ color: tokens.warning }}>{data.strings.mismatch.weak.toUpperCase()} {data.strings.mismatch.pct}% below {data.strings.mismatch.strong.toUpperCase()} at midday: check shading or soiling</span>
              )}
            </div>
          </>
        )}
      </SectionCard>

      {b.present && (
        <SectionCard title="Battery" subtitle="Daily charge range: each bar runs from the lowest to the highest charge that day">
          <StatRow>
            <StatTile label="Charged / discharged" value={`${b.charge_kwh ?? '—'} / ${b.discharge_kwh ?? '—'} kWh`} sub={vsPrev(b.discharge_kwh, p.batt_discharge_kwh)} />
            <StatTile label="Lowest charge" value={b.soc_min == null ? '—' : `${b.soc_min}%`} sub={b.soc_avg == null ? undefined : `average ${b.soc_avg}%`} />
            <StatTile label="Time at full" value={b.hours_full == null ? '—' : `${b.hours_full} h`} />
            {b.temp_max != null && <StatTile label="Highest temperature" value={`${b.temp_max} °C`} accent={b.temp_max >= 40 ? tokens.warning : undefined} />}
          </StatRow>
          {b.soc_days.length > 0 && (
            <div style={{ height: 200 }}>
              <Bar data={socChart!} options={{ responsive: true, maintainAspectRatio: false, animation: false, plugins: { legend: { display: false } },
                scales: { x: axis, y: { ...axis, min: 0, max: 100 } } }} />
            </div>
          )}
        </SectionCard>
      )}

      <SectionCard title="Inverter" subtitle="Temperatures, output limit and fault flags">
        <StatRow>
          <StatTile label="Temperature" value={inv.temp_max == null ? '—' : `${inv.temp_max} °C`} sub={inv.temp_avg == null ? undefined : `max · average ${inv.temp_avg} °C`}
                    accent={(inv.temp_max ?? 0) >= 65 ? tokens.warning : undefined} />
          {inv.dc_temp_max != null && <StatTile label="Heatsink" value={`${inv.dc_temp_max} °C`} sub="max" />}
          <StatTile label="Peak output" value={inv.peak_w == null ? '—' : `${(inv.peak_w / 1000).toFixed(2)} kW`} sub={inv.rated_w ? `of ${(inv.rated_w / 1000).toFixed(1)} kW rated` : undefined} />
          <StatTile label="At rated output" value={fmtMinutes(inv.clip_min)} sub="clipping" accent={inv.clip_min > 0 ? tokens.warning : undefined} />
          <StatTile label="Fault / warning flags" value={String(inv.flag_count)} accent={inv.flag_count ? tokens.warning : undefined}
                    sub={inv.state_changes ? `${inv.state_changes} mode changes` : 'no mode changes'} />
        </StatRow>
        {inv.temp_series.length > 1 && (
          <div style={{ height: 180 }}>
            <Line data={tempChart!} options={{ responsive: true, maintainAspectRatio: false, animation: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { display: false } },
              scales: { x: { ...axis, ticks: { ...axis.ticks, maxTicksLimit: 8, maxRotation: 0 } }, y: axis } }} />
          </div>
        )}
        {inv.flags.length > 0 && (
          <Table head={['When', 'Register', 'Value']} maxHeight={240}>
            {inv.flags.slice().reverse().map((f, i) => <tr key={i}><Td left>{fmtStamp(f.at)}</Td><Td>{f.field.replace(/_/g, ' ')}</Td><Td>{f.value}</Td></tr>)}
          </Table>
        )}
      </SectionCard>

      <SectionCard title="Solar against the day-ahead forecast" subtitle="Inside range = share of daytime slots where measured power fell between P10 and P90">
        {data.forecast.length === 0 ? <Notice>No scored forecast days in this window.</Notice> : (
          <Table head={['Day', 'Forecast', 'Measured', 'Off by', 'Inside range']} maxHeight={320}>
            {data.forecast.slice().reverse().map(f => {
              const off = f.forecast_kwh && f.measured_kwh != null ? Math.round(((f.measured_kwh - f.forecast_kwh) / f.forecast_kwh) * 100) : null;
              return (
                <tr key={f.day}>
                  <Td left>{fmtDateIst(f.day)}</Td><Td>{kwh(f.forecast_kwh)}</Td><Td>{kwh(f.measured_kwh)}</Td>
                  <Td color={off != null && Math.abs(off) >= 20 ? tokens.warning : undefined}>{off == null ? '—' : `${off > 0 ? '+' : ''}${off}%`}</Td>
                  <Td color={(f.inside_pct ?? 100) < 70 ? tokens.warning : undefined}>{f.inside_pct == null ? '—' : `${f.inside_pct}%`}</Td>
                </tr>
              );
            })}
          </Table>
        )}
      </SectionCard>
    </>
  );
}
