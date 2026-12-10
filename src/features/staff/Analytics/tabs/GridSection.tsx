import React, { useMemo } from 'react';
import { Line } from 'react-chartjs-2';
import type { ChartOptions } from 'chart.js';
import { SectionCard, StatRow, StatTile, useChartZoomState, ZoomResetButton } from '../sections/shared';
import { createDragZoomPlugins } from '../../../../shared/components/SiteDataPanel/chartUtils';
import { fmtMinutes } from '../scope';
import { fmtDateIst, fmtStamp, fmtTimeIst } from '../ist';
import { Notice, Table, Td, useTokens } from './ui';

type PhaseKey = 'l1' | 'l2' | 'l3';
export interface GridReport {
  exact: boolean; basis_note: string | null;
  trip: {
    limits: { over_v1: number; under_v1: number; over_hz1: number; under_hz1: number; [k: string]: number } | null; limits_read_at: string | null;
    phases: Record<PhaseKey, { highest: number | null; lowest: number | null; margin_v: number | null; near_min: number | null }>;
    frequency: { highest: number | null; lowest: number | null; margin_hz: number | null; near_min: number | null };
  };
  cuts: { list: { start: string; end: string; minutes: number; phases: string; inverter: 'on battery' | 'on solar' | 'off' | 'unknown' }[]; count: number; total_min: number; longest_min: number };
  events: { over: Record<PhaseKey, number>; under: Record<PhaseKey, number>; frequency_min: number; imbalance_min: number };
  baseline: { over: Record<PhaseKey, number>; under: Record<PhaseKey, number> };
  disconnects: { count: number | null };
  series: { t: string; l1: number | null; l2: number | null; l3: number | null; hz: number | null }[];
  bands: { supply_v: [number, number]; grid_code_hz: [number, number] };
}

const PH: PhaseKey[] = ['l1', 'l2', 'l3'];
const COLORS: Record<PhaseKey, string> = { l1: '#1d4ed8', l2: '#ea580c', l3: '#0f766e' };
const v = (x: number | null | undefined, d = 1, u = ' V') => (x == null ? '—' : `${x.toFixed(d)}${u}`);
const t = fmtStamp;
// Per phase, higher/lower only when 25% off the usual and at least 10 minutes apart.
const trend = (now: Record<PhaseKey, number>, base: Record<PhaseKey, number>) => {
  const d = PH.flatMap(p => (Math.abs(now[p] - base[p]) < 10 ? [] : now[p] > base[p] * 1.25 ? [`${p.toUpperCase()} higher`] : now[p] < base[p] * 0.75 ? [`${p.toUpperCase()} lower`] : []));
  return d.length ? d.join(', ') : 'same as usual';
};

// One legend entry per line group: the second line of a pair is hidden.
const HIDE = new Set(['Trip limit low', 'Supply low']);
const LIMIT_LINES = new Set(['Trip limits', 'Trip limit low', 'Supply ±6%', 'Supply low', 'Grid code']);
function makeOptions(stamps: string[], longWindow: boolean, onZoom: () => void): ChartOptions<'line'> {
  return {
    responsive: true, maintainAspectRatio: false, animation: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      zoom: createDragZoomPlugins(onZoom),
      legend: { labels: { boxWidth: 12, font: { size: 11 }, filter: i => !HIDE.has(i.text) } },
      // The flat limit lines are in the legend; repeating them on every hover is noise.
      tooltip: { filter: i => !LIMIT_LINES.has(i.dataset.label ?? ''), callbacks: { title: items => (items.length ? t(stamps[items[0].dataIndex]) : '') } },
    },
    scales: {
      x: { ticks: { maxTicksLimit: 8, maxRotation: 0, font: { size: 10 },
        callback(value) { const iso = stamps[Number(value)]; return iso ? (longWindow ? fmtDateIst : fmtTimeIst)(iso) : ''; } } },
      y: { ticks: { font: { size: 10 } } },
    },
  };
}

/** One bar per phase: trip zones at the ends, the supply band in the middle, and the window's lowest→highest. */
function TripBars({ grid }: { grid: GridReport }) {
  const tokens = useTokens();
  const lim = grid.trip.limits;
  if (lim?.over_v1 == null) return null;
  const items = [
    ...PH.map(p => ({ key: p.toUpperCase(), lo: grid.trip.phases[p].lowest, hi: grid.trip.phases[p].highest, tripLo: lim.under_v1, tripHi: lim.over_v1,
                      band: grid.bands.supply_v, margin: grid.trip.phases[p].margin_v, unit: 'V', d: 1, color: COLORS[p], near: 5 })),
    { key: 'Frequency', lo: grid.trip.frequency.lowest, hi: grid.trip.frequency.highest, tripLo: lim.under_hz1, tripHi: lim.over_hz1,
      band: grid.bands.grid_code_hz, margin: grid.trip.frequency.margin_hz, unit: 'Hz', d: 2, color: '#7c3aed', near: 0.5 },
  ];
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12, marginBottom: 14 }}>
      {items.map(it => {
        const span = it.tripHi - it.tripLo;
        const min = it.tripLo - span * 0.08, max = it.tripHi + span * 0.08;
        const pos = (x: number) => `${Math.max(0, Math.min(100, ((x - min) / (max - min)) * 100))}%`;
        const tone = it.margin == null ? tokens.textMuted : it.margin < it.near * 0.4 ? tokens.danger : it.margin < it.near ? tokens.warning : tokens.success;
        return (
          <div key={it.key} style={{ border: `1px solid ${tokens.border}`, borderRadius: 14, padding: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', marginBottom: 8 }}>
              <b>{it.key}</b>
              <span style={{ color: tone, fontWeight: 700 }}>{it.margin == null ? 'no data' : `${it.margin.toFixed(it.d)} ${it.unit} to trip`}</span>
            </div>
            <div style={{ position: 'relative', height: 18, borderRadius: 6, background: tokens.surfaceMuted, overflow: 'hidden' }}>
              <div style={{ position: 'absolute', left: 0, width: pos(it.tripLo), top: 0, bottom: 0, background: tokens.dangerSoft }} />
              <div style={{ position: 'absolute', left: pos(it.tripHi), right: 0, top: 0, bottom: 0, background: tokens.dangerSoft }} />
              <div style={{ position: 'absolute', left: pos(it.band[0]), width: `calc(${pos(it.band[1])} - ${pos(it.band[0])})`, top: 0, bottom: 0, background: tokens.successSoft }} />
              {it.lo != null && it.hi != null && (
                <div title={`${it.lo}–${it.hi} ${it.unit}`} style={{ position: 'absolute', left: pos(it.lo), width: `calc(${pos(it.hi)} - ${pos(it.lo)} + 3px)`, top: 5, height: 8, borderRadius: 3, background: it.color }} />
              )}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: tokens.textMuted, marginTop: 6, fontFamily: 'Fira Code, monospace' }}>
              <span>low {it.lo == null ? '—' : it.lo.toFixed(it.d)}</span><span>trips {it.tripLo}/{it.tripHi}</span><span>high {it.hi == null ? '—' : it.hi.toFixed(it.d)}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function GridSection({ grid }: { grid: GridReport }) {
  const tokens = useTokens();
  const lim = grid.trip.limits;
  const near = (m: number | null) => (m != null && m < 5 ? tokens.warning : undefined);

  const stamps = useMemo(() => grid.series.map(p => p.t), [grid]);
  const hasHz = grid.series.some(p => p.hz != null);
  const vZoom = useChartZoomState();
  const hzZoom = useChartZoomState();
  // Memoized on the data only: rebuilding options on any other render would wipe the zoom.
  const [opts, hzOpts] = useMemo(() => {
    const span = stamps.length ? new Date(stamps[stamps.length - 1]).getTime() - new Date(stamps[0]).getTime() : 0;
    return [makeOptions(stamps, span > 48 * 3_600_000, () => vZoom.onZoomComplete.current()),
            makeOptions(stamps, span > 48 * 3_600_000, () => hzZoom.onZoomComplete.current())];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stamps]);
  const zoomed = vZoom.isZoomed || hzZoom.isZoomed;
  const resetZoom = () => { vZoom.resetZoom(); hzZoom.resetZoom(); };
  const flat = (y: number, label: string, color: string) =>
    ({ label, data: stamps.map(() => y), borderColor: color, borderDash: [6, 4], borderWidth: 1, pointRadius: 0, pointHoverRadius: 0, spanGaps: false, normalized: true });
  const chart = useMemo(() => ({
    labels: stamps,
    datasets: [
      ...PH.map(p => ({ label: p.toUpperCase(), data: grid.series.map(s => s[p]), borderColor: COLORS[p], borderWidth: 1.4, pointRadius: 0, spanGaps: false, normalized: true })),
      ...(lim?.over_v1 != null ? [flat(lim.over_v1, 'Trip limits', '#dc2626'), flat(lim.under_v1, 'Trip limit low', '#dc2626')] : []),
      flat(grid.bands.supply_v[1], 'Supply ±6%', '#16a34a'),
      flat(grid.bands.supply_v[0], 'Supply low', '#16a34a'),
    ],
  }), [grid, lim, stamps]);
  const hzChart = useMemo(() => ({
    labels: stamps,
    datasets: [
      { label: 'Frequency (Hz)', data: grid.series.map(s => s.hz), borderColor: '#7c3aed', borderWidth: 1.2, pointRadius: 0, spanGaps: false, normalized: true },
      flat(grid.bands.grid_code_hz[1], 'Grid code', '#16a34a'),
      flat(grid.bands.grid_code_hz[0], 'Supply low', '#16a34a'),
    ],
  }), [grid, stamps]);

  return (
    <>
      <SectionCard title="Grid vs the inverter's trip limits"
                   subtitle={lim?.over_v1 != null ? `How close the grid came to making the inverter disconnect. Limits read from the inverter ${grid.trip.limits_read_at ? t(grid.trip.limits_read_at) : ''}.` : 'Trip limits not read from the inverter yet.'}>
        {grid.basis_note && <Notice>{grid.basis_note}</Notice>}
        <TripBars grid={grid} />
        <Table head={['Phase', 'Trip limit', 'Highest', 'Lowest', 'Closest to trip', 'Minutes near trip']}>
          {PH.map(p => {
            const s = grid.trip.phases[p];
            return (
              <tr key={p}>
                <Td left>{p.toUpperCase()}</Td>
                <Td>{lim?.over_v1 != null ? `${lim.under_v1}–${lim.over_v1} V` : '—'}</Td>
                <Td>{v(s.highest)}</Td><Td>{v(s.lowest)}</Td>
                <Td color={near(s.margin_v)}>{v(s.margin_v)}</Td>
                <Td color={(s.near_min ?? 0) > 0 ? tokens.warning : undefined}>{s.near_min == null ? '—' : fmtMinutes(s.near_min)}</Td>
              </tr>
            );
          })}
          <tr>
            <Td left>Frequency</Td>
            <Td>{lim?.over_v1 != null ? `${lim.under_hz1}–${lim.over_hz1} Hz` : '—'}</Td>
            <Td>{v(grid.trip.frequency.highest, 2, ' Hz')}</Td><Td>{v(grid.trip.frequency.lowest, 2, ' Hz')}</Td>
            <Td>{v(grid.trip.frequency.margin_hz, 2, ' Hz')}</Td>
            <Td>{grid.trip.frequency.near_min == null ? '—' : fmtMinutes(grid.trip.frequency.near_min)}</Td>
          </tr>
        </Table>
        <div style={{ marginTop: 8, fontSize: '0.78rem', color: tokens.textMuted }}>Near trip = within 5 V or 0.5 Hz of the inverter's limit.</div>
        <div style={{ marginTop: 10, fontSize: '0.84rem' }}>
          Inverter disconnects: <b>{grid.disconnects.count == null ? 'not recorded (grid-relay register not polled in this window)' : grid.disconnects.count}</b>
        </div>
      </SectionCard>

      <SectionCard title="Voltage per phase" subtitle="Power cuts are left out. Dashed: the inverter's trip limit (red) and the 230 V ±6% supply limits (green). Drag or Ctrl+scroll to zoom."
                   action={<ZoomResetButton visible={zoomed} onClick={resetZoom} />}>
        {grid.series.length ? <div style={{ height: 240 }}><Line ref={vZoom.chartRef} data={chart} options={opts} /></div> : <Notice>No grid readings in this window.</Notice>}
        {grid.series.length > 0 && (hasHz
          ? <div style={{ height: 140, marginTop: 12 }}><Line ref={hzZoom.chartRef} data={hzChart} options={hzOpts} /></div>
          : <Notice>No frequency readings in this window.</Notice>)}
      </SectionCard>

      <SectionCard title="Power cuts" subtitle="Real cuts only (all phases, or one phase lost), merged across phases and cut to the window.">
        <StatRow>
          <StatTile label="Cuts" value={String(grid.cuts.count)} />
          <StatTile label="Total" value={fmtMinutes(grid.cuts.total_min)} />
          <StatTile label="Longest" value={fmtMinutes(grid.cuts.longest_min)} />
        </StatRow>
        {grid.cuts.list.length > 0 && (
          <Table head={['Started', 'Ended', 'Length', 'Phases', 'Inverter']}>
            {grid.cuts.list.map(c => (
              <tr key={c.start}><Td left>{t(c.start)}</Td><Td>{t(c.end)}</Td><Td>{fmtMinutes(c.minutes)}</Td><Td>{c.phases}</Td><Td>{c.inverter}</Td></tr>
            ))}
          </Table>
        )}
      </SectionCard>

      <SectionCard title="Other grid events" subtitle={`Supply outside ${grid.bands.supply_v[0]}–${grid.bands.supply_v[1]} V (230 V ±6%) or the grid-code frequency band. Minutes, never added to cut time.`}>
        <Table head={['Event', 'L1', 'L2', 'L3', 'vs last 7 days']}>
          <tr><Td left>Over voltage</Td>{PH.map(p => <Td key={p}>{fmtMinutes(grid.events.over[p])}</Td>)}
            <Td>{trend(grid.events.over, grid.baseline.over)}</Td></tr>
          <tr><Td left>Under voltage</Td>{PH.map(p => <Td key={p}>{fmtMinutes(grid.events.under[p])}</Td>)}
            <Td>{trend(grid.events.under, grid.baseline.under)}</Td></tr>
          <tr><Td left>Frequency outside {grid.bands.grid_code_hz.join('–')} Hz</Td><Td>{fmtMinutes(grid.events.frequency_min)}</Td><Td>—</Td><Td>—</Td><Td>—</Td></tr>
          <tr><Td left>Phase imbalance over 2%</Td><Td>{fmtMinutes(grid.events.imbalance_min)}</Td><Td>—</Td><Td>—</Td><Td>—</Td></tr>
        </Table>
      </SectionCard>
    </>
  );
}
