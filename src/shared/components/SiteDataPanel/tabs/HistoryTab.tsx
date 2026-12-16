/**
 * History tab (2026-11-19, layout Dec 15): the answer first (own power %, solar made over home used on one scale), then the
 * chart beside a comparison table; alerts sit behind one toolbar button. Whole home where the site
 * has the parts (inverter + grid board + EV), else "Inverter circuits only". Spec
 * docs/superpowers/specs/2026-11-19-history-tab-redesign-design.md (mockups A3 + C); scenarios
 * docs/test-scenarios/history-tab-redesign.md.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Bar as CJBar, Line as CJLine } from 'react-chartjs-2';
import { BarController, Chart as ChartJS, LineController, type ChartOptions } from 'chart.js';
import { apiService, type HouseDay, type HouseholdDay, type SiteEvent } from '../../../../services/api';
import { createDragZoomPlugins, useChartZoomState, ZoomResetButton } from '../chartUtils';
import { ChartLegend, Seg, ink, inkMuted, legendFrom, segBtn, segWrap } from './cardParts';
import { HistoryCalendar } from './HistoryCalendar';
import { halfHourPerKw, SLOT_MS } from './solarCardModel';
import {
  addDays, avgPerKw, balanceGap, buildFlags, customRange, dayStartMs, daysBetween, daysOf, fmtDay, istDay, perDay, periodRange, prevRange,
  sentence, slotsToFlows, totals, unbalanced, weeks, type Metric, type Period, type Totals,
} from './historyModel';

// the 7-day bars mix a line ("Solar made") into a bar chart: both controllers must be registered
ChartJS.register(BarController, LineController);

const SOLAR = '#F07522', BATT = '#0F9F8F', GRID = '#3B82F6', MADE = '#9A3412';
const MAX_DAYS = 400; // the daily route's cap
const FLAG_ROWS = 3;  // "Anything wrong?" shows this many lines, then "Show all N"
const k1 = (v: number) => v.toFixed(1);
const hhmm = (ms: number) => new Date(ms).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Kolkata' });

/** Solar made above home used on one kWh scale: the solar that went straight to the home lines up in both rows. */
const Flow: React.FC<{ t: Totals; isDark: boolean }> = ({ t, isDark }) => {
  const lost = Math.max(0, t.pv - t.fromSolar - t.toBattery - t.exported);
  const all = t.exported + t.toBattery + lost + t.fromSolar + t.fromBattery + t.fromGrid || 1;
  const seg = (v: number, bg: string, radius?: string): React.CSSProperties => ({
    flex: `${Math.max(0, v)} 1 0`, minWidth: 0, overflow: 'hidden', background: bg, color: '#12151A', borderRadius: radius,
    display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: v > 0 ? '0 clamp(4px, 1.2vw, 14px)' : 0, fontSize: '0.8125rem', lineHeight: 1.3,
  });
  const word = (v: number, name: string) => (v / all >= 0.12 ? <><b style={{ fontSize: '1.05rem' }}>{k1(v)}</b><span>{name}</span></> : null);
  const row: React.CSSProperties = { display: 'flex', gap: 2, height: 68 };
  const big = (name: string, v: number, right: boolean): React.ReactNode => (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: right ? 'flex-end' : 'flex-start', fontSize: '0.8125rem', lineHeight: 1.3 }}>
      <span>{name}</span><b style={{ fontSize: 'clamp(1.05rem, 2vw, 1.5rem)', whiteSpace: 'nowrap' }}>{k1(v)} kWh</b>
    </div>
  );
  const inRight = (t.fromBattery + t.fromGrid) / all >= 0.2, inLeft = (t.exported + t.toBattery + lost) / all >= 0.2;
  return (
    <div data-testid="history-flow" style={{ display: 'flex', flexDirection: 'column', gap: 4, color: ink(isDark) }}>
      {!inRight && big('Solar made', t.pv, false)}
      <div style={row}>
        <div style={seg(t.exported, '#F9CFAE', '12px 0 0 12px')}>{word(t.exported, 'Exported')}</div>
        <div title={`${k1(t.toBattery)} kWh into the battery`} style={seg(t.toBattery, BATT)}>{word(t.toBattery, 'To battery')}</div>
        <div title={`${k1(lost)} kWh not accounted for`} style={seg(lost, isDark ? '#3A4150' : '#C9D1D6')} />
        <div style={seg(t.fromSolar, SOLAR, '0 12px 0 0')}>{word(t.fromSolar, 'To the home')}</div>
        <div style={{ flex: `${t.fromBattery + t.fromGrid} 1 0`, minWidth: 0, display: 'flex', alignItems: 'center', paddingLeft: 12 }}>{inRight && big('Solar made', t.pv, false)}</div>
      </div>
      <div style={row}>
        <div style={{ flex: `${t.exported + t.toBattery + lost} 1 0`, minWidth: 0, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', paddingRight: 12 }}>{inLeft && big('Home used', t.home, true)}</div>
        <div style={seg(t.fromSolar, SOLAR, '0 0 0 12px')}>{word(t.fromSolar, 'From solar')}</div>
        <div title={`${k1(t.fromBattery)} kWh from the battery`} style={seg(t.fromBattery, BATT)}>{word(t.fromBattery, 'From battery')}</div>
        <div style={seg(t.fromGrid, GRID, '0 12px 12px 0')}>{word(t.fromGrid, 'From grid')}</div>
      </div>
      {!inLeft && big('Home used', t.home, false)}
      <p style={{ margin: '6px 0 0', fontSize: '0.8125rem', color: 'var(--muted-foreground)' }}>
        Battery: {k1(t.toBattery)} kWh in from solar, {k1(t.fromBattery)} kWh out to the home.{lost >= 0.05 ? ` Grey: ${k1(lost)} kWh of solar not accounted for.` : ''}
      </p>
    </div>
  );
};

interface Props { siteId: string; isDark: boolean; nowMs?: number }

const HistoryTab: React.FC<Props> = ({ siteId, isDark, nowMs }) => {
  const now = nowMs ?? Date.now();
  const today = istDay(now);
  const [period, setPeriod] = useState<Period>('today');
  const [offset, setOffset] = useState(0);
  const [pick, setPick] = useState(() => { const r = periodRange('30d', 0, now); return { start: r.start, end: r.end }; });
  const [view, setView] = useState<'chart' | 'table'>('chart');
  const [detail, setDetail] = useState(false);
  const [metric, setMetric] = useState<Metric>('own');
  const [picked, setPicked] = useState<string | null>(null);
  const [showAllFlags, setShowAllFlags] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [day, setDay] = useState<HouseholdDay | null>(null);
  const [prevDay, setPrevDay] = useState<HouseholdDay | null>(null);
  const [days, setDays] = useState<HouseDay[]>([]);
  const [panelKw, setPanelKw] = useState<number | null>(null); // none saved for the site = no per-kW figures
  const [estimate, setEstimate] = useState<string | null>(null); // backend: the period includes days estimated from two meters
  const [events, setEvents] = useState<SiteEvent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set()); // series switched off in the legend
  const zoom = useChartZoomState();
  const toggle = (name: string) => setHidden(h => { const n = new Set(h); if (!n.delete(name)) n.add(name); return n; });

  const range = useMemo(() => (period === 'custom' ? customRange(pick.start, pick.end, offset) : periodRange(period, offset, dayStartMs(today))),
    [period, offset, today, pick.start, pick.end]);
  const prev = useMemo(() => prevRange(range), [range]);
  useEffect(() => { zoom.resetZoom(); }, [range.start, range.end, zoom.resetZoom]); // other days = other slots: a kept zoom would be wrong

  useEffect(() => {
    let live = true;
    setLoading(true); setError(null);
    const back = Math.min(90, daysBetween(prev.start, today) + 1);
    const jobs: Promise<unknown>[] = [
      apiService.getSiteEvents(siteId, back).then(r => { if (live) setEvents(r.events); }).catch(() => { if (live) setEvents([]); }),
    ];
    if (period === 'today') {
      jobs.push(apiService.getHouseholdDay(siteId, range.end).then(r => { if (live) { setDay(r); setPanelKw(r.panel_kw || null); setEstimate(r.estimate_note ?? null); } }));
      jobs.push(apiService.getHouseholdDay(siteId, prev.end).then(r => { if (live) setPrevDay(r); }));
    } else {
      // the route caps at 400 days: a long custom span skips the comparison
      const from = range.len * 2 <= MAX_DAYS ? prev.start : range.start;
      jobs.push(apiService.getHouseholdDaily(siteId, from, range.end).then(r => { if (live) { setDays(r.days); setPanelKw(r.panel_kw || null); setEstimate(r.estimate_note ?? null); } }));
    }
    Promise.all(jobs)
      .catch(e => {
        if (!live) return;
        const msg = e instanceof Error ? e.message : '';
        // a 404 page means the server predates the household routes (backend not deployed yet); never show raw HTML
        setError(/not found|<html/i.test(msg) ? "the server doesn't have the History data routes yet (backend update not deployed)"
          : msg.startsWith('<') || !msg ? 'History is unavailable right now' : msg);
      })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [siteId, period, range.start, range.end, range.len, prev.start, prev.end, today]);

  // ── numbers ──
  const inRange = days.filter(d => d.date >= range.start && d.date <= range.end);
  const inPrev = days.filter(d => d.date >= prev.start && d.date <= prev.end);
  let cur: Totals;
  let before: Totals | null;
  let lastMs = 0;
  if (period === 'today') {
    const slots = day?.slots ?? [];
    lastMs = slots.length ? Date.parse(slots[slots.length - 1].ts) + 15 * 60_000 : 0;
    cur = totals([slotsToFlows(slots)]);
    // a running day compares with the same hours of the day before (spec decision)
    before = prevDay ? totals([slotsToFlows(prevDay.slots, range.end === today ? lastMs - 864e5 : Infinity)]) : null;
  } else {
    // the average finished day: today is not over, and periods of unequal whole-home days compare fairly
    const done = inRange.filter(d => d.date !== today);
    cur = perDay(totals(done.length ? done : inRange));
    before = inPrev.length ? perDay(totals(inPrev)) : null;
  }
  const running = period === 'today' && range.end === today;
  const hasBattery = period === 'today' ? (day?.slots ?? []).some(s => s.soc != null) : inRange.some(d => d.soc_max != null);
  const { list: flags, checks } = buildFlags(period === 'today' ? [] : inRange, events, range, hasBattery, today);
  const flagged = new Set(flags.flatMap(f => f.dates));
  const openCount = flags.reduce((t, f) => t + f.open, 0);
  const empty = cur.counted === 0;
  const weekly = period !== 'today' && range.len > 60;

  // solar kWh per kW of panels: so far for one day, the average full day for a longer period
  const avg = panelKw && period !== 'today' ? avgPerKw(inRange, panelKw, today) : null;
  const prevAvg = panelKw && period !== 'today' ? avgPerKw(inPrev, panelKw, today).value : null;
  const perKw = panelKw == null ? null : avg ? avg.value : cur.pv / panelKw;
  const perKwBefore = panelKw == null ? null : period !== 'today' ? prevAvg : before && before.counted > 0 ? before.pv / panelKw : null;

  // ── chart ──
  const chart = useMemo(() => {
    if (period === 'today') {
      const slots = day?.slots ?? [];
      const labels = slots.map(s => new Date(s.ts).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Kolkata' }));
      // plain lines, each in its own stack: stacked without a fill, a line would sit at the sum, not its own value
      const line = (lab: string, key: 'from_solar_kw' | 'from_battery_kw' | 'from_grid_kw', c: string) =>
        ({ label: lab, data: slots.map(s => s[key]), borderColor: c, borderWidth: 2, fill: false, stack: key, pointRadius: 0, tension: 0, yAxisID: 'src' });
      const ds: any[] = [
        { label: 'Solar made', data: slots.map(s => s.pv_kw), borderColor: MADE, borderWidth: 2.5, fill: false, stack: 'pv', pointRadius: 0, tension: 0, yAxisID: 'y' },
        { label: 'Home used', data: slots.map(s => s.home_kw), borderColor: ink(isDark), borderWidth: 2.5, fill: false, stack: 'home', pointRadius: 0, tension: 0, yAxisID: 'y' },
        line('From solar', 'from_solar_kw', SOLAR), line('From battery', 'from_battery_kw', BATT), line('From grid', 'from_grid_kw', GRID),
        { label: 'Battery %', data: slots.map(s => s.soc), borderColor: BATT, borderDash: [6, 4], borderWidth: 2, fill: false, stack: 'soc', pointRadius: 0, tension: 0, yAxisID: 'soc' },
      ];
      if (detail) {
        ds.push({ label: 'Inverter output', data: slots.map(s => s.inv_out_kw), borderColor: '#f43f5e', borderDash: [4, 2], borderWidth: 1.5, fill: false, stack: 'inv', pointRadius: 0, yAxisID: 'y' });
        ds.push({ label: 'Inverter-side load', data: slots.map(s => s.inverter_kw), borderColor: '#8b5cf6', borderWidth: 1.5, fill: false, stack: 'invload', pointRadius: 0, yAxisID: 'y' });
      }
      return { labels, datasets: ds.map(d => ({ ...d, hidden: hidden.has(d.label) })) };
    }
    const rows = weekly ? weeks(inRange, range) : daysOf(range).map(d => inRange.find(x => x.date === d));
    const bar = (lab: string, key: 'from_solar_kwh' | 'from_battery_kwh' | 'from_grid_kwh', c: string) =>
      ({ type: 'bar' as const, label: lab, data: rows.map(r => r?.[key] ?? null), backgroundColor: rows.map(r => (r?.whole_home ? c : `${c}80`)), borderColor: c, stack: 'home' });
    return {
      labels: weekly ? rows.map(r => `Week of ${fmtDay(r!.date)}`) : daysOf(range).map(fmtDay),
      datasets: [
        bar('From solar', 'from_solar_kwh', SOLAR), bar('From battery', 'from_battery_kwh', BATT), bar('From grid', 'from_grid_kwh', GRID),
        { type: 'line' as const, label: 'Solar made', data: rows.map(r => r?.pv_kwh ?? null), borderColor: MADE, backgroundColor: MADE, pointRadius: 4, borderWidth: 2.5, tension: 0.25, spanGaps: true, stack: 'pv' },
      ].map(d => ({ ...d, hidden: hidden.has(d.label) })),
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period, day, days, detail, hidden, range.start, range.end, weekly, isDark]);

  const perKwRef = useRef<{ rows: (number | null)[]; what: string }>({ rows: [], what: '' });
  // the two kW panels share one scale, from the series that are showing
  const kwMax = period === 'today' ? Math.max(0.5, ...chart.datasets.filter((d: any) => !d.hidden && d.yAxisID !== 'soc').flatMap((d: any) => d.data.map((v: number | null) => v ?? 0))) : undefined;
  const options = useMemo<ChartOptions<any>>(() => ({
    responsive: true, maintainAspectRatio: false, animation: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { display: false },
      zoom: createDragZoomPlugins(() => zoom.onZoomComplete.current()),
      tooltip: { callbacks: {
        footer: (items: any[]) => { const v = perKwRef.current.rows[items[0]?.dataIndex ?? -1]; return v == null ? '' : `Solar per kW of panels: ${v.toFixed(2)} kWh (${perKwRef.current.what})`; },
        label: (it: any) => ` ${it.dataset.label}: ${it.parsed.y == null ? '–' : Number(it.parsed.y).toFixed(2)} ${it.dataset.yAxisID === 'soc' ? '%' : period === 'today' ? 'kW' : 'kWh'}` } },
    },
    scales: {
      x: { stacked: true, ticks: { color: inkMuted(isDark), maxTicksLimit: 8, maxRotation: 0 }, grid: { display: false } },
      ...(period === 'today' ? {
        // one chart, three panels on one time axis; Chart.js puts the heaviest `weight` at the top of a stack
        y: { stack: 'panels', stackWeight: 3, weight: 3, offset: true, min: 0, max: kwMax, ticks: { color: inkMuted(isDark), maxTicksLimit: 4 }, title: { display: true, text: 'kW', color: inkMuted(isDark) } },
        src: { stack: 'panels', stackWeight: 3, weight: 2, offset: true, min: 0, max: kwMax, ticks: { color: inkMuted(isDark), maxTicksLimit: 4 }, title: { display: true, text: 'Sources', color: inkMuted(isDark) } },
        soc: { stack: 'panels', stackWeight: 1.4, weight: 1, offset: true, min: 0, max: 100, ticks: { color: inkMuted(isDark), maxTicksLimit: 3, callback: (v: any) => `${v}%` }, title: { display: true, text: 'Battery', color: inkMuted(isDark) } },
      } : {
        y: { stacked: true, beginAtZero: true, ticks: { color: inkMuted(isDark) }, title: { display: true, text: 'kWh', color: inkMuted(isDark) } },
      }),
    },
  }), [isDark, period, kwMax]);

  // per chart label: each half hour (on its first 15-min slot's row and the next), each day or each week
  const perKwRows = useMemo<(number | null)[]>(() => {
    if (!panelKw) return [];
    if (period === 'today') {
      return halfHourPerKw((day?.slots ?? []).map(s => {
        const ms = Date.parse(s.ts);
        return { ms, actual: ms + SLOT_MS <= now ? s.pv_kw : null };
      }), panelKw);
    }
    const rows = weekly ? weeks(inRange, range) : daysOf(range).map(d => inRange.find(x => x.date === d));
    return rows.map(r => (r?.pv_kwh == null ? null : r.pv_kwh / panelKw));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panelKw, period, day, days, range.start, range.end, weekly, Math.floor(now / SLOT_MS)]);
  const perKwWhat = period === 'today' ? '30 min' : weekly ? 'week' : 'day';
  perKwRef.current = { rows: perKwRows, what: perKwWhat };

  // ── render ──
  const card: React.CSSProperties = {
    background: isDark ? 'rgba(15,23,42,0.6)' : 'rgba(255,255,255,0.85)', borderRadius: 20, padding: '18px 20px',
    border: `1px solid ${isDark ? 'rgba(148,163,184,0.15)' : 'rgba(15,159,143,0.18)'}`, display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0,
  };
  const h2: React.CSSProperties = { margin: 0, fontFamily: 'Rubik, sans-serif', fontWeight: 700, fontSize: '1.05rem', color: ink(isDark) };
  const muted: React.CSSProperties = { margin: 0, fontFamily: 'Rubik, sans-serif', fontSize: '0.8125rem', color: 'var(--muted-foreground)' };
  const note = estimate ?? (day?.note && period === 'today' ? day.note : null);
  const until = running && lastMs ? hhmm(lastMs) : '';
  const [headline, was] = sentence(cur, before, period !== 'today' ? `over these ${range.len} days` : running ? 'today' : `on ${fmtDay(range.end)}`,
    running, period !== 'today' ? 'in the period before' : running ? `by ${until} the day before` : 'the day before');
  const scope = period === 'today' ? (cur.basis === 'inverter' ? 'Inverter circuits only.' : '')
    : cur.basis === 'inverter' ? 'Average day, inverter circuits only.'
    : cur.counted < cur.of ? `Average day from the ${cur.counted} of ${cur.of} finished days with whole-home readings.` : `Average day over ${cur.of} finished days.`;
  const cols = period !== 'today' ? ['Average day', 'Before'] : running ? ['Today', 'Yesterday'] : ['This day', 'Day before'];
  const num = (v: number | null | undefined, d = 1) => (v == null ? '–' : v.toFixed(d));
  const rows: [string, string, string][] = [
    ['Own power', cur.ownPct == null ? '–' : `${cur.ownPct}%`, before?.ownPct == null ? '–' : `${before.ownPct}%`],
    ['Solar made', num(cur.pv), num(before?.pv)],
    ...(panelKw ? [['Solar per kW of panels', num(perKw, 2), num(perKwBefore, 2)] as [string, string, string]] : []),
    ['Home used', num(cur.home), num(before?.home)],
    ['Bought from grid', num(cur.bought), num(before?.bought)],
    ['Exported', num(cur.exported), num(before?.exported)],
    ['Battery used', num(cur.fromBattery), num(before?.fromBattery)],
  ];
  const th: React.CSSProperties = { padding: '8px 0', fontSize: '0.8125rem', fontWeight: 400, color: 'var(--muted-foreground)', borderBottom: '1px solid var(--border)' };
  const td: React.CSSProperties = { padding: '10px 0', textAlign: 'right', borderBottom: '1px solid var(--border)', fontVariantNumeric: 'tabular-nums' };

  return (
    <motion.div key="history" initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* toolbar */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
        <Seg<Period> label="Period" value={period} isDark={isDark} onChange={p => { setPeriod(p); setOffset(0); setPicked(null); zoom.resetZoom(); }}
          options={[['today', 'Today'], ['7d', '7 days'], ['30d', '30 days'], ['custom', 'Pick dates']]} />
        <div role="group" aria-label="Step" style={segWrap(isDark)}>
          <button type="button" aria-label="Previous period" onClick={() => setOffset(o => o - 1)} style={segBtn(false, true, isDark)}>‹</button>
          <span style={{ ...segBtn(false, false, isDark), cursor: 'default', display: 'inline-flex', alignItems: 'center' }}>
            {range.len === 1 ? fmtDay(range.end) : `${fmtDay(range.start)} – ${fmtDay(range.end)}`}
          </span>
          <button type="button" aria-label="Next period" disabled={offset >= 0} onClick={() => setOffset(o => Math.min(0, o + 1))}
            style={{ ...segBtn(false, false, isDark), opacity: offset >= 0 ? 0.4 : 1 }}>›</button>
        </div>
        <div data-testid="history-flags" style={{ marginLeft: 'auto' }}>
          <button type="button" aria-expanded={alertsOpen} disabled={!flags.length} onClick={() => setAlertsOpen(o => !o)}
            style={{ minHeight: 36, padding: '0 14px', borderRadius: 10, cursor: flags.length ? 'pointer' : 'default', fontFamily: 'Rubik, sans-serif', fontSize: '0.875rem', fontWeight: 600,
              border: `1px solid ${flags.length ? (isDark ? 'rgba(251,191,36,0.4)' : '#F0D48A') : 'var(--border)'}`,
              background: flags.length ? (isDark ? 'rgba(245,158,11,0.12)' : '#FFF6DF') : 'transparent',
              color: flags.length ? (isDark ? '#FBBF24' : '#7A4A05') : 'var(--muted-foreground)' }}>
            {flags.length === 0 ? `All clear · ${checks} checks`
              : `${flags.length} ${flags.length === 1 ? 'issue' : 'issues'}${openCount ? ` · ${openCount} open` : ''} · ${checks - new Set(flags.map(f => f.kind)).size} of ${checks} checks passed`}
          </button>
        </div>
      </div>
      {period === 'custom' && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
          {([['From', 'start'], ['To', 'end']] as const).map(([lab, key]) => (
            <label key={key} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: '0.875rem', color: ink(isDark) }}>{lab}
              <input type="date" value={pick[key]}
                min={key === 'start' ? addDays(pick.end, -(MAX_DAYS - 1)) : pick.start} max={key === 'start' ? pick.end : today}
                onChange={e => { const v = e.target.value; if (v) { setPick(p => ({ ...p, [key]: v })); setOffset(0); } }}
                style={{ minHeight: 44, borderRadius: 10, border: '1px solid var(--border)', padding: '0 10px', background: 'transparent', color: 'inherit', font: 'inherit' }} />
            </label>
          ))}
        </div>
      )}
      {error && <div role="alert" style={{ ...card, color: '#b91c1c' }}>History unavailable: {error}</div>}

      {alertsOpen && flags.length > 0 && (
        <section data-testid="history-flag-list" aria-label="Alerts" style={{ ...card, gap: 4, padding: '6px 20px' }}>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column' }}>
            {(showAllFlags ? flags : flags.slice(0, FLAG_ROWS)).map((f, i) => (
              <li key={f.kind + f.title} style={{ borderTop: i ? '1px solid var(--border)' : undefined }}>
                <details>
                  <summary style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, cursor: 'pointer', listStyle: 'none', color: ink(isDark) }}>
                    <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: '50%', flex: 'none', background: f.tone === 'amber' ? '#F59E0B' : '#94A3B8' }} />
                    <span style={{ flex: '1 1 auto', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 600, fontSize: '0.9375rem' }} title={f.title}>{f.title}</span>
                    {f.count > 1 && <span style={{ flex: 'none', fontSize: '0.8125rem', fontWeight: 700, fontVariantNumeric: 'tabular-nums', padding: '1px 8px', borderRadius: 999, background: isDark ? 'rgba(148,163,184,0.15)' : '#F1F5F9' }}>×{f.count}</span>}
                    {f.open > 0 && <span style={{ flex: 'none', fontSize: '0.75rem', fontWeight: 700, color: isDark ? '#FBBF24' : '#B45309' }}>open</span>}
                    <span style={{ ...muted, flex: 'none', whiteSpace: 'nowrap' }}>{f.when}</span>
                  </summary>
                  <p style={{ ...muted, padding: '0 0 10px 18px' }}>{f.detail}</p>
                </details>
              </li>
            ))}
          </ul>
          {flags.length > FLAG_ROWS && (
            <button type="button" onClick={() => setShowAllFlags(v => !v)}
              style={{ alignSelf: 'flex-start', minHeight: 36, border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', fontWeight: 600, fontSize: '0.875rem', color: 'var(--brand-green)' }}>
              {showAllFlags ? 'Show fewer' : `Show all ${flags.length}`}
            </button>
          )}
        </section>
      )}

      {/* 1. the answer */}
      <section data-testid="history-where" style={{ ...card, gap: 18, padding: 'clamp(18px, 2.6vw, 30px)' }}>
        {empty ? <p style={muted}>{loading ? 'Loading history…' : 'No readings for this period yet.'}</p> : (
          <>
            <div>
              <h2 style={{ margin: 0, fontFamily: 'Rubik, sans-serif', fontWeight: 600, fontSize: 'clamp(1.4rem, 3vw, 2.1rem)', lineHeight: 1.15, color: ink(isDark) }}>{headline}</h2>
              <p style={{ ...muted, marginTop: 8, fontSize: '0.9375rem', lineHeight: 1.5 }}>{[was, scope, note ? `${note}.` : ''].filter(Boolean).join(' ')}</p>
            </div>
            <Flow t={cur} isDark={isDark} />
            {unbalanced(cur) && (
              <p style={muted} title="Solar made minus (to the home + into the battery + exported)">
                Figures don't fully balance: solar made and where it went differ by {k1(Math.abs(balanceGap(cur)))} kWh.
              </p>
            )}
          </>
        )}
      </section>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'stretch' }}>

      {/* 1. chart */}
      <section data-testid="history-chart" style={{ ...card, flex: '999 1 520px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h2 style={h2}>{period === 'today' ? 'Through the day' : period === '30d' ? '30 days at a glance' : weekly ? 'Week by week' : 'Day by day'}</h2>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {period === 'today' && view === 'chart' && (
              <div style={segWrap(isDark)}>
                <button type="button" aria-pressed={detail} onClick={() => setDetail(!detail)} style={segBtn(detail, true, isDark)}>Inverter detail</button>
              </div>
            )}
            {period !== '30d' && <Seg<'chart' | 'table'> label="View" value={view} isDark={isDark} onChange={setView} options={[['chart', 'Chart'], ['table', 'Table']]} />}
            <ZoomResetButton visible={zoom.isZoomed} onClick={zoom.resetZoom} />
          </div>
        </div>
        {loading && empty ? <p style={muted}>Loading history…</p>
          : period === 'today' && day?.reason === 'older_than_90_days' ? <p style={muted}>Detailed readings are kept for 90 days. Use 7 days, 30 days or Pick dates to see this day's totals.</p>
          : period === '30d' ? (
            <HistoryCalendar days={inRange} range={range} flagged={flagged} isDark={isDark} metric={metric} onMetric={setMetric}
              picked={picked} onPick={setPicked}
              onOpen={d => { setPeriod('today'); setPicked(null); setOffset(-daysBetween(d, today)); }} />
          ) : view === 'table' ? (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8125rem', minWidth: 520 }}>
                <thead><tr>{[period === 'today' ? 'Time' : weekly ? 'Week' : 'Day', 'Solar made', 'Home', 'From solar', 'From battery', 'From grid', ...(panelKw ? [`Solar kWh per kW (${perKwWhat})`] : [])].map(h => (
                  <th key={h} style={{ textAlign: 'left', padding: 8, borderBottom: '2px solid var(--border)' }}>{h}</th>))}</tr></thead>
                <tbody>{chart.labels.map((l: string, i: number) => (
                  <tr key={l + i}><td style={{ padding: 8 }}>{l}</td>
                    {['Solar made', '', 'From solar', 'From battery', 'From grid'].map(l => {
                      // by name: Today and the bars order their series differently; '' = home, the sum of the three sources
                      const at = (n: string) => chart.datasets.find((d: any) => d.label === n)?.data[i];
                      const v = l ? at(l) : ['From solar', 'From battery', 'From grid'].reduce((t: number, n) => t + (at(n) ?? 0), 0);
                      return <td key={l} style={{ padding: 8, fontFamily: 'Fira Code, monospace' }}>{v == null ? '–' : Number(v).toFixed(2)}</td>;
                    })}
                    {panelKw && (
                      <td style={{ padding: 8, fontFamily: 'Fira Code, monospace' }}>
                        {period === 'today' && Date.parse(day?.slots[i]?.ts ?? '') % (2 * SLOT_MS) ? '' : perKwRows[i]?.toFixed(2) ?? '–'}
                      </td>
                    )}</tr>))}</tbody>
              </table>
            </div>
          ) : (
            <div>
              <ChartLegend items={legendFrom(chart.datasets.map((d: any) => ({ ...d, fill: false, backgroundColor: d.borderColor })))} hidden={hidden} onToggle={toggle} />
              <p style={{ ...muted, marginBottom: 8 }}>Click a name to hide or show it. Drag across the chart to zoom in.</p>
              <div style={{ height: period === 'today' ? 440 : 320 }}>
                {period === 'today'
                  ? <CJLine ref={zoom.chartRef} data={chart as any} options={options} />
                  : <CJBar ref={zoom.chartRef} data={chart as any} options={options} />}
              </div>
            </div>
          )}
      </section>

      {/* 2. against the period before */}
      <section data-testid="history-compare" style={{ ...card, flex: '1 1 280px' }}>
        <h2 style={h2}>{period === 'today' ? (running ? 'Against yesterday' : 'Against the day before') : 'Against the period before'}</h2>
        <p style={muted}>{[until ? `Both days up to ${until}.` : '', panelKw ? `Panels: ${panelKw} kW.` : ''].filter(Boolean).join(' ')}</p>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: 'Rubik, sans-serif', color: ink(isDark) }}>
          <thead><tr>
            <th scope="col" style={{ ...th, textAlign: 'left', width: '46%' }}>kWh</th>
            {cols.map(c => <th key={c} scope="col" style={{ ...th, textAlign: 'right' }}>{c}</th>)}
          </tr></thead>
          <tbody>{rows.map(([name, a, b]) => (
            <tr key={name}>
              <th scope="row" style={{ ...td, textAlign: 'left', fontWeight: 400, fontSize: '0.875rem' }}>{name}</th>
              <td style={{ ...td, fontWeight: 600, fontSize: '1.05rem' }}>{a}</td>
              <td style={{ ...td, fontSize: '0.875rem', color: 'var(--muted-foreground)' }}>{b}</td>
            </tr>
          ))}</tbody>
        </table>
        <p style={{ ...muted, marginTop: 'auto' }}>Bought includes grid power that charges the battery, so it can be higher than the home's "From grid".</p>
      </section>
      </div>
    </motion.div>
  );
};

export default HistoryTab;
