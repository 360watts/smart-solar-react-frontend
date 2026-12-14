import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, Line } from 'react-chartjs-2';
import { apiService } from '../../../../services/api';
import { SectionCard, StatRow, StatTile, LoadingBlock } from '../sections/shared';
import { coverageTone, fmtAgo, fmtMinutes, fmtPct, silentRange, type Range } from '../scope';
import { fmtDateIst, fmtStamp, fmtTimeIst } from '../ist';
import { Pattern, PowerSeries, SilentBanner, WhyStopped, type Drops, type Why } from './SilentBlocks';
import type { DeviceRow } from './DevicesTab';
import SiteSections from '../SiteSections';
import type { AnalyticsSite } from '../types';
import { Heatmap, Notice, Pill, Table, Td, toneColors, useTokens } from './ui';
import { resolveCssVar } from '../../../../shared/lib/resolveCssVar';

interface Detail extends DeviceRow {
  last_heartbeat?: string | null;
  free_heap_median?: number | null;
  heartbeat_series?: { hour: string; count: number; rssi: number | null; free_heap_min: number | null }[];
  interval_hist?: { le: number | null; count: number }[];
  interval_span?: { from: string; to: string; rows: number } | null;
  power_series?: { t: string; w: number | null }[];
  why_stopped?: Why | null;
  drops?: Drops;
  earlier?: { type: string; from: string; to: string; heartbeats: number; reboots: number | null; free_heap_min: number | null; events: Record<string, number> }[];
  event_log: { at: string; device_ts: string | null; event: string; payload: Record<string, unknown> }[];
  incident_log: { id: number; title: string; severity: string; status: string; category: string; ts_start: string; ts_end: string | null }[];
}

const hourLabel = (iso: string) => `${fmtDateIst(iso)} ${fmtTimeIst(iso)}`;
/** "2,000 readings, 10 Dec 14:02 – 14:10 IST (8 min)": what the interval figures actually cover. */
type Span = { from: string; to: string; rows: number };
export function spanLength(s: Span): string {
  const sec = Math.round((new Date(s.to).getTime() - new Date(s.from).getTime()) / 1000);
  return sec < 120 ? `${sec} s` : fmtMinutes(Math.round(sec / 60));
}
export const spanText = (s: Span) => `${s.rows.toLocaleString()} readings, ${fmtStamp(s.from)} – ${fmtStamp(s.to)} IST (${spanLength(s)})`;

export default function DeviceDrilldown({ kind, deviceId, range, site }: {
  kind: 'device' | 'plug'; deviceId: number; range: Range; site: AnalyticsSite | null;
}) {
  const tokens = useTokens();
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  // A device silent the whole window opens on its last active stretch instead (once; "back" returns to the window).
  const [override, setOverride] = useState<Range | null>(null);
  const jumped = useRef(false);
  const eff = override ?? range;
  const startIso = eff.start.toISOString();
  const endIso = eff.end.toISOString();
  const rangeKey = `${range.start.getTime()}-${range.end.getTime()}`;

  useEffect(() => { setOverride(null); jumped.current = false; }, [rangeKey]);

  useEffect(() => {
    // Silent through the whole window up to now: nothing in it, and the last reading is older than its start.
    if (!d || jumped.current || d.buckets_seen !== 0 || !d.last_reading_at || new Date(d.last_reading_at) >= range.start) return;
    jumped.current = true;
    setOverride(silentRange(range, d.last_reading_at));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d]);

  useEffect(() => {
    let cancelled = false;
    setD(null); setError(null);
    (kind === 'plug' ? apiService.getAnalyticsPlugDetail(deviceId, startIso, endIso) : apiService.getAnalyticsDeviceDetail(deviceId, startIso, endIso))
      .then(r => { if (!cancelled) setD(r.device); })
      .catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load device'); });
    return () => { cancelled = true; };
  }, [kind, deviceId, startIso, endIso]);

  const hbChart = useMemo(() => {
    if (!d?.heartbeat_series) return null;  // plugs have no heartbeats
    const s = d.heartbeat_series;
    // Chart.js paints on canvas, which can't read var(--x): resolve the theme colours first (else they draw black).
    const [primary, muted, warning] = ['--primary', '--muted-foreground', '--warning'].map(v => resolveCssVar(v));
    return {
      labels: s.map(p => hourLabel(p.hour)),
      datasets: [
        { label: 'RSSI %', data: s.map(p => p.rssi), borderColor: primary, yAxisID: 'y', pointRadius: 0, spanGaps: false },
        { label: 'Heartbeats / h', data: s.map(p => p.count), borderColor: muted, borderDash: [4, 4], yAxisID: 'y1', pointRadius: 0 },
        ...(s.some(p => p.free_heap_min != null) ? [{ label: 'Free heap min (kB)', data: s.map(p => (p.free_heap_min == null ? null : p.free_heap_min / 1024)), borderColor: warning, yAxisID: 'y1', pointRadius: 0 }] : []),
      ],
    };
  }, [d, tokens]);

  if (error) return <Notice tone="bad">{error}</Notice>;
  if (!d) return <LoadingBlock height={320} />;

  const fail = d.coverage_pct < 75;
  const events = Object.entries(d.events ?? {});
  return (
    <>
      {d.buckets_seen === 0 && !d.last_reading_at && <Notice tone="warn">{d.name} has never sent data.</Notice>}
      {override && <SilentBanner name={d.name} since={override.end.toISOString()} onBack={() => setOverride(null)} />}
      <SectionCard
        title={`${d.name} · ${d.serial}`}
        subtitle={`${d.kind}${d.model ? ` · ${d.model}` : ''}${d.firmware ? ` · firmware ${d.firmware}` : ''}${d.site_id ? ` · site ${d.site_id}` : ' · no site (standalone)'}`}
        action={d.kind !== 'plug' ? <Link to={`/devices/${d.id}/dashboard`} style={{ fontSize: '0.82rem', fontWeight: 700, color: tokens.primary }}>Open device page →</Link> : undefined}
      >
        <StatRow>
          <StatTile label="Status" value={d.online ? 'Online' : 'Offline'} accent={d.online ? tokens.success : tokens.danger}
                    sub={d.kind === 'plug' ? `data ${fmtAgo(d.last_reading_at)}` : `heartbeat ${fmtAgo(d.last_heartbeat)}, data ${fmtAgo(d.last_reading_at)}`} />
          <StatTile label="Coverage" value={fmtPct(d.coverage_pct)} accent={toneColors(tokens, coverageTone(d.coverage_pct)).fg}
                    sub={d.basis_note ?? `${d.samples_per_bucket} samples / 5 min`} />
          <StatTile label="Longest gap" value={fmtMinutes(d.longest_gap_min)} accent={d.longest_gap_min >= 30 ? tokens.warning : undefined} />
          <StatTile label="Interval" value={d.interval_s == null ? '—' : `${d.interval_s} s`} sub={d.interval_span ? `median of the last ${spanLength(d.interval_span)} of data` : undefined} />
          <StatTile label="Stored lag" value={d.lag_s == null ? '—' : `${d.lag_s} s`} sub="received − device time"
                    accent={(d.lag_s ?? 0) > 60 ? tokens.warning : undefined} />
        </StatRow>
        {d.kind !== 'plug' && (
          <StatRow>
            <StatTile label="Reboots" value={String(d.reboots ?? 0)} accent={(d.reboots ?? 0) >= 3 ? tokens.warning : undefined}
                      sub={d.free_heap_min == null && d.kind === 'meter' ? 'uptime-counter resets' : 'boot events'} />
            <StatTile label="Heartbeats" value={String(d.heartbeats ?? 0)} />
            <StatTile label="RSSI" value={d.rssi_median == null ? '—' : `${d.rssi_median}%`} sub={d.rssi_min == null ? undefined : `min ${d.rssi_min}%`}
                      accent={(d.rssi_min ?? 100) < 30 ? tokens.warning : undefined} />
            {d.free_heap_min != null && (
              <StatTile label="Free heap" value={d.free_heap_min == null ? '—' : `${Math.round(d.free_heap_min / 1024)} kB`} sub="minimum in window" />
            )}
            <StatTile label="Incidents" value={String(d.incidents?.total ?? 0)} sub={d.incidents?.open ? `${d.incidents.open} still open` : 'none open'}
                      accent={d.incidents?.open ? tokens.warning : undefined} />
          </StatRow>
        )}
        {fail && <Notice tone="warning">Coverage is under 75 % in this window: check the heatmap below for when the data stopped.</Notice>}
      </SectionCard>

      {d.kind === 'plug' && d.power_series && <PowerSeries series={d.power_series} />}
      {d.kind === 'plug' && d.why_stopped && <WhyStopped why={d.why_stopped} />}
      {d.kind === 'plug' && d.drops && <Pattern drops={d.drops} />}

      <SectionCard title="Coverage by hour (IST)" subtitle="Each cell is one hour; red = nothing received">
        <Heatmap days={d.heatmap} />
      </SectionCard>

      {d.kind !== 'plug' && hbChart && (
        <SectionCard title="Link and memory" subtitle={`${fmtStamp(startIso)} – ${fmtStamp(endIso)} IST, one point per hour: heartbeat signal (RSSI) and count, and free heap where the firmware sends it. Count 0 = no heartbeat that hour`}>
          {!d.heartbeat_series?.some(h => h.count) ? <Notice>No heartbeats in this window.</Notice> : (
            <div style={{ height: 240 }}>
              <Line data={hbChart} options={{
                responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
                plugins: { legend: { labels: { color: resolveCssVar('--muted-foreground') } } },
                scales: { x: { ticks: { color: resolveCssVar('--muted-foreground'), autoSkip: true, maxTicksLimit: 12, maxRotation: 0 } },
                          y: { position: 'left', min: 0, max: 100, title: { display: true, text: 'RSSI %' }, ticks: { color: resolveCssVar('--muted-foreground') } },
                          y1: { position: 'right', grid: { drawOnChartArea: false }, ticks: { color: resolveCssVar('--muted-foreground') } } },
              }} />
            </div>
          )}
        </SectionCard>
      )}

      {d.interval_hist && (
      <SectionCard title="Sample intervals" subtitle={`Gaps between consecutive readings, from the newest ${d.interval_span ? spanText(d.interval_span) : '2,000 readings'}; not the whole window for a fast device. 'same second' = several readings stamped with the same second`}>
        {d.interval_hist.length === 0 ? <Notice>No readings in this window.</Notice> : (
          <div style={{ height: 200 }}>
            <Bar data={{
              labels: d.interval_hist.map(h => (h.le == null ? '> 15 min' : h.le === 0 ? 'same second' : h.le < 60 ? `≤ ${h.le} s` : `≤ ${h.le / 60} min`)),
              datasets: [{ label: 'Intervals', data: d.interval_hist.map(h => h.count), backgroundColor: resolveCssVar('--primary') }],
            }} options={{ responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } },
                          scales: { x: { ticks: { color: resolveCssVar('--muted-foreground') } }, y: { ticks: { color: resolveCssVar('--muted-foreground') } } } }} />
          </div>
        )}
      </SectionCard>
      )}

      {d.kind !== 'plug' && (d.earlier ?? []).map(e => (
        <SectionCard key={e.from} title={`Earlier as ${e.type === 'energy_meter' ? 'energy meter' : e.type}`}
          subtitle={`${fmtDateIst(e.from)} to ${fmtDateIst(e.to)} (IST); not counted in the numbers above`}>
          <StatRow>
            <StatTile label="Heartbeats" value={e.heartbeats.toLocaleString()} />
            {e.reboots != null && <StatTile label="Restarts" value={String(e.reboots)} />}
            {e.free_heap_min != null && <StatTile label="Free heap min (kB)" value={Math.round(e.free_heap_min / 1024).toLocaleString()} />}
          </StatRow>
          {Object.keys(e.events).length > 0 && (
            <div style={{ fontSize: 12, marginTop: 8 }}>{Object.entries(e.events).map(([k, v]) => `${k} ${v}`).join(' · ')}</div>
          )}
        </SectionCard>
      ))}

      {d.kind !== 'plug' && (
        <SectionCard title="Events" subtitle={events.length ? events.map(([k, v]) => `${k} ${v}`).join(' · ') : 'No events in this window'}>
          {d.event_log.length > 0 && (
            <Table head={['Received', 'Device time', 'Event', 'Details']}>
              {d.event_log.map((e, i) => (
                <tr key={i}>
                  <Td left>{fmtStamp(e.at)}</Td>
                  <Td>{e.device_ts ? fmtTimeIst(e.device_ts) : '—'}</Td>
                  <Td><Pill tone={e.event === 'boot' ? 'warning' : 'none'}>{e.event}</Pill></Td>
                  <Td title={JSON.stringify(e.payload)}>
                    <span style={{ fontFamily: 'Fira Code, monospace', fontSize: '0.75rem' }}>
                      {JSON.stringify(e.payload).slice(0, 80)}
                    </span>
                  </Td>
                </tr>
              ))}
            </Table>
          )}
        </SectionCard>
      )}

      {d.kind !== 'plug' && (
        <SectionCard title="Incidents" subtitle="Incidents on this device overlapping the window">
          {d.incident_log.length === 0 ? <Notice tone="good">No incidents in this window.</Notice> : (
            <Table head={['Started', 'Title', 'Severity', 'Status', 'Duration']}>
              {d.incident_log.map(i => {
                const mins = Math.round(((i.ts_end ? new Date(i.ts_end).getTime() : Date.now()) - new Date(i.ts_start).getTime()) / 60000);
                return (
                  <tr key={i.id}>
                    <Td left>{fmtStamp(i.ts_start)}</Td>
                    <Td>{i.title}</Td>
                    <Td><Pill tone={i.severity}>{i.severity}</Pill></Td>
                    <Td>{i.status}</Td>
                    <Td>{fmtMinutes(mins)}{i.ts_end ? '' : ' (open)'}</Td>
                  </tr>
                );
              })}
            </Table>
          )}
        </SectionCard>
      )}
      {/* The gateway reads the inverter, so the site's energy and solar analysis belongs to it. */}
      {d.kind === 'gateway' && site && site.site_id === d.site_id && (
        <SiteSections site={site} range={eff} />
      )}
    </>
  );
}
