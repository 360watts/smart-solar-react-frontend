/**
 * Solar card: actual generation, the P50 forecast and its likely range in one chart, KPI tiles on top.
 * Window: Day (15-min slots; today by default, or any day clicked on the daily chart) / Daily (the last
 * 7 days and the next forecast days, in kWh). Replaced the "Solar Generation Forecast" and
 * "Forecast vs Actual" cards (Nov 18, 2026). Scenarios: docs/test-scenarios/solar-forecast-card.md.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { usePersistedState } from '../../../hooks/usePersistedState';
import { Line as CJLine } from 'react-chartjs-2';
import type { ChartOptions, Plugin, TooltipItem } from 'chart.js';
import { useChartZoomState, ZoomResetButton, createDragZoomPlugins } from '../chartUtils';
import { resolveCssVar } from '../../../lib/resolveCssVar';
import { IST_TIMEZONE } from '../../../../app/constants';
import { ChartLegend, KpiRow, KpiTile, Seg, groupLabel, groupRow, ink, inkMuted, legendFrom, segBtn, segWrap } from './cardParts';
import {
  bandOf, buildSlots, dailyTotals, eventLines, eventSpans, forecastDays, halfHourPerKw, istMidnight, todayDot, todayKpis, trimNight, withLead, DAY_MS, EVENT_COLOR, EVENT_GLYPH, SLOT_MS, type SolarLead, type SolarWindow,
} from './solarCardModel';

const IST = IST_TIMEZONE;
const ACT = '#F07522';
const FC_LIGHT = '#0F9F8F';
const FC_DARK = '#2dd4bf'; // the light teal at 40% vanished on navy
const GHI = '#eab308';
const PER_KW_LIGHT = '#7c3aed';
const PER_KW_DARK = '#a78bfa';

// Shown in the dev logs so you can tell which build the browser is running.

export interface SolarCardProps {
  isDark: boolean;
  forecast: any[];   // solar forecast rows (p10_kw / p50_kw / p90_kw / ghi_input_wm2), today and the next days
  accuracy: any;     // forecast-accuracy response: timeseries of the last 7 days + next 24 h
  panelKw?: number | null; // installed panel size (site capacity_kw); none = no per-kW line
  nowMs?: number;    // tests
}

const time = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: IST });
const day = (ms: number) => new Date(ms).toLocaleDateString([], { weekday: 'short', day: 'numeric', timeZone: IST });
const k1 = (v: number) => v.toFixed(1);
const signed = (v: number) => `${v > 0 ? '+' : ''}${v}%`;

const cell: React.CSSProperties = { padding: '8px 12px', textAlign: 'right', fontFamily: 'Fira Code, monospace', fontSize: '0.8125rem', borderBottom: '1px solid var(--border)' };
function Table({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <div style={{ maxHeight: 340, overflow: 'auto', borderRadius: 12, border: '1px solid var(--border)' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 420 }}>
        <thead style={{ position: 'sticky', top: 0, background: 'var(--card)' }}>
          <tr>{head.map((h, i) => <th key={h} style={{ ...cell, textAlign: i ? 'right' : 'left', fontFamily: 'Rubik, sans-serif', fontWeight: 600 }}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} style={{ ...cell, textAlign: j ? 'right' : 'left', color: 'var(--foreground)' }}>{c}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  );
}

const SolarCard: React.FC<SolarCardProps> = (p) => {
  const now = p.nowMs ?? Date.now();
  const today0 = istMidnight(now);
  const [win, setWin] = usePersistedState<SolarWindow>('360w.solar.window', 'day', ['day', 'daily']);
  const [dayMs, setDayMs] = useState(today0);
  const [view, setView] = usePersistedState<'chart' | 'table'>('360w.solar.view', 'chart', ['chart', 'table']);
  const [ghi, setGhi] = usePersistedState<boolean>('360w.solar.ghi', false);
  const zoom = useChartZoomState();
  const [leadPick, setLead] = usePersistedState<SolarLead>('360w.solar.lead', 'auto', ['auto', 'latest', 'day']);
  const rawTs: any[] = p.accuracy?.timeseries ?? [];
  // the switch shows only once the backend sends the day-ahead columns (an older backend keeps Latest)
  const hasDa = rawTs.some(r => r.da_p50_kw != null);
  const lead: SolarLead = hasDa ? leadPick : 'latest';
  const { ts, forecast: fc } = useMemo(() => withLead(rawTs, p.forecast, lead, now), [rawTs, p.forecast, lead, now]);
  const isToday = dayMs === today0;
  const isFuture = dayMs > today0;

  // every window reads data already loaded: switching never refetches
  const slots = useMemo(() => trimNight(buildSlots(dayMs, dayMs + DAY_MS, ts, fc, now)),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [ts, fc, dayMs, Math.floor(now / SLOT_MS)]);
  // why solar dipped (staff): markers + shading on the 15-min day view, docs/test-scenarios/solar-dip-reasons.md
  const spans = useMemo(() => (win === 'day' ? eventSpans(p.accuracy?.solar_events, slots, now) : []),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [p.accuracy, slots, win, Math.floor(now / SLOT_MS)]);
  const spansRef = useRef(spans); spansRef.current = spans;
  const hasSpans = spans.length > 0;
  const dailyBand = p.accuracy?.daily_range ?? null;   // null until calibrate_site has fitted one: slot sums are used then
  const days = useMemo(() => [...dailyTotals(ts, now, 7, dailyBand), ...forecastDays(p.forecast, now, 3, dailyBand)],
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [ts, p.forecast, dailyBand, Math.floor(now / SLOT_MS)]);
  const todayIdx = days.findIndex(d => d.partial);

  const daily = win === 'daily';
  const nowIdx = daily ? todayIdx : isToday ? slots.findIndex(s => s.ms <= now && now < s.ms + SLOT_MS) : -1;
  const nowRef = useRef(nowIdx); nowRef.current = nowIdx;
  // Daily: today's hollow dot travels along the dotted link from yesterday's actual to today's forecast with the clock
  const dayFrac = Math.min(Math.max((now - today0) / DAY_MS, 0), 1);
  const dayFracRef = useRef(dayFrac); dayFracRef.current = dayFrac;
  const todayIdxRef = useRef(todayIdx); todayIdxRef.current = todayIdx;
  const isDailyRef = useRef(false); isDailyRef.current = win === 'daily';

  const slotsRef = useRef(slots); slotsRef.current = slots;
  const daysRef = useRef(days); daysRef.current = days;
  const ghiOn = ghi && !daily && slots.some(s => s.ghi != null);

  const openDay = (ms: number) => { setDayMs(ms); setWin('day'); zoom.resetZoom(); };
  const openDayRef = useRef(openDay); openDayRef.current = openDay;

  // Daily: kWh generated per kW of panels, full days only (today is still filling up)
  const panelKw = p.panelKw != null && p.panelKw > 0 ? p.panelKw : null;
  const perKwOf = (d: (typeof days)[number]) => (panelKw == null || d.partial || d.future || d.actual == null ? null : d.actual / panelKw);
  const perKwOn = panelKw != null && (daily || !isFuture);
  const PER_KW = p.isDark ? PER_KW_DARK : PER_KW_LIGHT;

  // ── chart data ──
  const FC = p.isDark ? FC_DARK : FC_LIGHT;
  const chartData = useMemo(() => {
    const base = { tension: 0, pointRadius: 0, pointStyle: 'line', fill: false };
    // the range is the only shaded area: actual is a plain line, so the two never blend into a third colour
    const edge = { borderColor: `${FC}80`, borderWidth: 1, borderDash: [2, 3] };
    const fade = { borderColor: (c: any) => (c.p1DataIndex <= nowRef.current ? `${FC}66` : undefined) };
    if (daily) {
      const band = days.some(d => d.p10 != null);
      return {
        labels: days.map(d => (d.partial ? 'Today' : day(d.ms))),
        datasets: [
          ...(band ? [
            { ...base, ...edge, label: '_p10', data: days.map(d => d.p10) },
            { ...base, ...edge, label: 'Likely range', data: days.map(d => d.p90), fill: '-1', backgroundColor: `${FC}24`, pointStyle: 'rect' },
          ] : []),
          { ...base, label: 'Forecast (P50)', data: days.map(d => d.p50), borderColor: FC, borderWidth: 2.2, borderDash: [6, 4], pointRadius: 4, pointStyle: 'circle', pointBackgroundColor: FC, segment: fade },
          { ...base, label: 'Actual', order: -1, data: days.map(d => (d.partial || d.future ? null : d.actual)), borderColor: ACT, backgroundColor: ACT, borderWidth: 2.6, pointRadius: 5, pointStyle: 'circle' },
          ...(perKwOn ? [{ ...base, label: 'Per kW of panels', yAxisID: 'perKw', data: days.map(perKwOf), borderColor: PER_KW, backgroundColor: PER_KW, borderWidth: 1.8, pointRadius: 3, pointStyle: 'circle' }] : []),
          // legend entry only: the plugin draws this line through today's moving dot (a category scale can't take fractional x)
          { ...base, label: 'Today, so far', order: -1, data: days.map(() => null), borderColor: ACT, borderWidth: 2.4, borderDash: [3, 4], pointRadius: 0, pointHoverRadius: 0, pointBackgroundColor: '#fff', pointStyle: 'circle' },
        ],
      };
    }
    const band = slots.some(s => s.p10 != null && s.p90 != null);
    return {
      labels: slots.map(s => time(s.ms)),
      datasets: [
        ...(band ? [
          { ...base, ...edge, label: '_p10', data: slots.map(s => s.p10) },
          { ...base, ...edge, label: 'Likely range (P10–P90)', data: slots.map(s => s.p90), fill: '-1', backgroundColor: `${FC}24`, pointStyle: 'rect' },
        ] : []),
        { ...base, label: 'Forecast (P50)', data: slots.map(s => s.p50), borderColor: FC, borderWidth: 2.2, borderDash: [6, 4], segment: fade },
        ...(!isFuture ? [{ ...base, label: 'Actual', order: -1, data: slots.map(s => s.actual), borderColor: ACT, borderWidth: 2.6 }] : []),
        ...(perKwOn && panelKw ? [{ ...base, label: 'Per kW of panels (30 min)', yAxisID: 'perKw', stepped: 'middle', data: halfHourPerKw(slots, panelKw), borderColor: PER_KW, borderWidth: 1.8 }] : []),
        ...(ghiOn ? [{ ...base, label: 'Sunlight (GHI)', yAxisID: 'ghi', data: slots.map(s => s.ghi), borderColor: GHI, borderWidth: 1.3 }] : []),
      ],
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [daily, days, todayIdx, slots, isFuture, ghiOn, perKwOn, panelKw, p.isDark]);

  const nowText = daily ? 'Today' : `Now ${time(now)}`;
  const overlay = useMemo<Plugin<'line'>>(() => ({
    id: 'solarCardNow',
    beforeDatasetsDraw(chart) {
      const { ctx, chartArea: a, scales } = chart as any;
      const sp = spansRef.current;
      if (sp.length && scales?.x && a) {   // dip reasons: shade the event's slots, a lettered dot above them
        const half = Math.abs(scales.x.getPixelForValue(1) - scales.x.getPixelForValue(0)) / 2;
        ctx.save();
        for (const { ev, i0, i1 } of sp) {
          const x0 = Math.max(scales.x.getPixelForValue(i0) - half, a.left), x1 = Math.min(scales.x.getPixelForValue(i1) + half, a.right);
          if (x1 <= x0) continue;
          const c = EVENT_COLOR[ev.kind] ?? '#8A92A0';
          ctx.fillStyle = `${c}1F`; ctx.fillRect(x0, a.top, x1 - x0, a.bottom - a.top);
          const cx = Math.min(Math.max((x0 + x1) / 2, a.left + 8), a.right - 8), cy = a.top - 11;
          ctx.beginPath(); ctx.arc(cx, cy, 8, 0, Math.PI * 2); ctx.fillStyle = c; ctx.fill();
          ctx.fillStyle = '#fff'; ctx.font = '700 10px Rubik, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(EVENT_GLYPH[ev.kind] ?? '?', cx, cy + 0.5);
        }
        ctx.restore();
      }
      const i = nowRef.current;
      if (!scales?.x || !a || i < 0) return;
      const px = scales.x.getPixelForValue(i);
      if (!(px >= a.left - 0.5 && px <= a.right + 0.5)) return;   // zoomed past it: draw nothing, not over the axes
      ctx.save();
      ctx.beginPath(); ctx.rect(a.left, a.top, a.right - a.left, a.bottom - a.top); ctx.clip();
      ctx.strokeStyle = ink(p.isDark); ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(px, a.top); ctx.lineTo(px, a.bottom); ctx.stroke();
      ctx.setLineDash([]); ctx.fillStyle = ink(p.isDark); ctx.font = '600 12px Rubik, sans-serif';
      const tw = ctx.measureText?.(nowText)?.width ?? 0;
      ctx.textAlign = px + 6 + tw > a.right ? 'right' : 'left';
      ctx.fillText(nowText, ctx.textAlign === 'right' ? px - 6 : px + 6, a.top + 12);
      ctx.restore();
    },
    // Daily: yesterday's actual -> today's hollow dot -> today's forecast, one dotted line through the dot
    afterDatasetsDraw(chart) {
      const { ctx, chartArea: a, scales } = chart as any;
      const ds = daysRef.current, ti = todayIdxRef.current, t = ds[ti];
      const dot = todayDot(ds, ti, dayFracRef.current);
      if (!scales?.x || !scales?.y || !a || !t || !dot || !isDailyRef.current) return;
      const X = (v: number) => scales.x.getPixelForValue(v), Y = (v: number) => scales.y.getPixelForValue(v);
      const px = X(dot.x), py = Y(dot.y);
      ctx.save();
      ctx.beginPath(); ctx.rect(a.left - 6, a.top - 14, a.right - a.left + 12, a.bottom - a.top + 14); ctx.clip();
      if (dot.link) {
        ctx.strokeStyle = ACT; ctx.lineWidth = 2.4; ctx.setLineDash([3, 4]);
        ctx.beginPath(); ctx.moveTo(X(ti - 1), Y(ds[ti - 1].actual ?? 0)); ctx.lineTo(px, py); ctx.lineTo(X(ti), Y(t.p50)); ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = ACT; ctx.lineWidth = 2; ctx.stroke();
      // label: a pill above-left of the dot, so it never sits on the forecast dot or the Today line
      const txt = `${(t.actual ?? 0).toFixed(1)} kWh`;
      ctx.font = '600 11px Fira Code, monospace';
      const tw = ctx.measureText?.(txt)?.width ?? 0, w = tw + 12, h = 18;
      const x0 = Math.max(a.left, Math.min(px - 10 - w, a.right - w)), y0 = Math.max(a.top - 4, py - 12 - h);
      ctx.fillStyle = resolveCssVar('--popover'); ctx.strokeStyle = p.isDark ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.14)'; ctx.lineWidth = 1;
      ctx.beginPath(); (ctx.roundRect ? ctx.roundRect(x0, y0, w, h, 6) : ctx.rect(x0, y0, w, h)); ctx.fill(); ctx.stroke();
      ctx.fillStyle = ink(p.isDark); ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(txt, x0 + 6, y0 + h / 2);
      ctx.restore();
    },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [nowText, p.isDark]);

  const options = useMemo<ChartOptions<'line'>>(() => ({
    responsive: true, maintainAspectRatio: false, animation: false,
    layout: { padding: daily ? { left: 8, right: 18, top: 4 } : hasSpans ? { top: 22 } : undefined },
    interaction: { mode: 'index', intersect: false },
    // daily: a click opens that day in 15-min detail
    onClick: (_e: any, els: any[]) => {
      if (!daily || !els?.length) return;
      const d = daysRef.current[els[0].index];
      if (d) openDayRef.current(d.ms);
    },
    onHover: (e: any, els: any[]) => { if (e?.native?.target) e.native.target.style.cursor = daily && els?.length ? 'pointer' : 'default'; },
    plugins: {
      legend: { display: false }, // HTML legend above the canvas
      tooltip: {
        backgroundColor: resolveCssVar('--popover'), titleColor: ink(p.isDark), bodyColor: inkMuted(p.isDark),
        borderColor: p.isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)', borderWidth: 1.5, padding: 10, cornerRadius: 10,
        titleFont: { family: 'Rubik, sans-serif', weight: 'bold' as const, size: 12 }, bodyFont: { family: 'Fira Code, monospace', size: 11 },
        filter: (it: TooltipItem<'line'>) => !String(it.dataset.label).startsWith('_') && it.dataset.label !== 'Today, so far' && it.parsed.y != null,
        callbacks: {
          title: (items: TooltipItem<'line'>[]) => {
            if (daily) { const d = daysRef.current[items[0]?.dataIndex ?? -1]; return d ? `${day(d.ms)}${d.partial ? ' (so far)' : d.future ? ' (forecast)' : ''}` : ''; }
            return String(items[0]?.label ?? '');
          },
          label: (it: TooltipItem<'line'>) => {
            const lab = String(it.dataset.label);
            const y = it.parsed.y ?? 0;
            const u = daily ? 'kWh' : 'kW';
            if (lab === 'Sunlight (GHI)') return ` GHI: ${Math.round(y)} W/m²`;
            if (lab === 'Per kW of panels') return ` Per kW: ${y.toFixed(2)} kWh/kW`;
            if (lab.startsWith('Per kW')) {   // 30-min steps
              const ms = slotsRef.current[it.dataIndex]?.ms ?? 0, from = ms - (ms % (2 * SLOT_MS));
              return ` Per kW: ${y.toFixed(2)} kWh/kW (${time(from)}–${time(from + 2 * SLOT_MS)})`;
            }
            if (lab.startsWith('Likely')) {
              const lo = (it.chart.data.datasets.find(d => d.label === '_p10')?.data[it.dataIndex] as number | null) ?? null;
              return ` Likely: ${lo == null ? '–' : lo.toFixed(daily ? 1 : 2)}–${y.toFixed(daily ? 1 : 2)} ${u}`;
            }
            return ` ${lab}: ${y.toFixed(daily ? 1 : 2)} ${u}`;
          },
          footer: (items: TooltipItem<'line'>[]) => {
            if (daily) {
              const d = daysRef.current[items[0]?.dataIndex ?? -1];
              const sofar = d?.partial ? [`So far: ${(d.actual ?? 0).toFixed(1)} of ${d.p50.toFixed(1)} kWh`] : [];
              return [...sofar, 'Click to see this day in 15-min detail'];
            }
            const idx = items[0]?.dataIndex ?? -1;
            const s = slotsRef.current[idx];
            return [...(s?.physics != null ? [`Physics estimate: ${s.physics.toFixed(2)} kW`] : []), ...eventLines(spansRef.current, idx)];
          },
        },
      },
      zoom: daily ? { zoom: { wheel: { enabled: false }, drag: { enabled: false }, pinch: { enabled: false } }, pan: { enabled: false } }
        : createDragZoomPlugins(() => zoom.onZoomComplete.current()),
    } as any,
    scales: {
      // offset: the first and last points sit half a step in from the axes (Daily: on them, with padding, so no dead strips)
      x: { offset: !daily,  ticks: { color: inkMuted(p.isDark), font: { family: 'Rubik, sans-serif', size: 12 }, maxRotation: 0, autoSkip: true, maxTicksLimit: daily ? 12 : 8 }, grid: { display: false } },
      y: {
        beginAtZero: true, grace: '8%', // headroom: the range and the peak never touch the top edge
        title: { display: true, text: daily ? 'kWh per day' : 'kW', color: inkMuted(p.isDark), font: { family: 'Rubik, sans-serif', size: 12, weight: 700 as any } },
        ticks: { color: inkMuted(p.isDark), font: { family: 'Fira Code, monospace', size: 11 }, padding: daily ? 16 : 3 },   // Daily: a gap between the numbers and the first day
        grid: { display: true, color: p.isDark ? 'rgba(148,163,184,0.09)' : 'rgba(15,23,42,0.06)' }, border: { display: false },
      },
      ...(ghiOn ? { ghi: { type: 'linear', position: 'right', beginAtZero: true, title: { display: true, text: 'W/m²', color: GHI }, ticks: { color: GHI, font: { size: 11 } }, grid: { drawOnChartArea: false } } } : {}),
      // Fixed scales suit any site (a clear day is 4–6 kWh/kW, full output is 0.5 per half hour). Auto-scaled, this line would sit on top of Actual: it is the same shape
      ...(perKwOn ? { perKw: { type: 'linear', position: 'right', min: 0, suggestedMax: daily ? 8 : 0.8, title: { display: true, text: daily ? 'kWh per kW' : 'kWh per kW, each 30 min', color: PER_KW, font: { family: 'Rubik, sans-serif', size: 12, weight: 700 } }, ticks: { color: PER_KW, font: { family: 'Fira Code, monospace', size: 11 }, padding: 12 }, grid: { drawOnChartArea: false }, border: { display: false } } } : {}),
    } as any,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [p.isDark, daily, ghiOn, perKwOn, hasSpans]);

  // ── KPI tiles ──
  const rangeSub = (lo: number | null, hi: number | null, fallback: string) => (lo != null && hi != null ? `Likely ${k1(lo)}–${k1(hi)} kWh` : fallback);
  let tiles: React.ReactNode;
  if (!daily) {
    const k = todayKpis(slots);
    const bd = bandOf(dailyBand);   // the day's total range is the daily band, not summed slot quantiles (those read too wide)
    if (bd && k.expected > 0) { k.lo = k.expected * bd.lo; k.hi = k.expected * bd.hi; }
    const pct = k.expected > 0 ? Math.round((k.soFar / k.expected) * 100) : null;
    tiles = (
      <KpiRow>
        {!isFuture && (
          <KpiTile isDark={p.isDark} tone="orange" label={isToday ? 'Generated so far' : 'Generated'} value={k1(k.soFar)} unit="kWh" bar={pct}
            sub={pct != null ? `${pct}% of ${isToday ? "today's " : 'the '}forecast` : 'No forecast for this day'} />
        )}
        <KpiTile isDark={p.isDark} tone="teal" label={isToday ? 'Expected today' : isFuture ? `Expected · ${day(dayMs)}` : 'Forecast'} value={`~${k1(k.expected)}`} unit="kWh"
          sub={rangeSub(k.lo, k.hi, 'Forecast P50')} />
        {!isFuture && (
          <KpiTile isDark={p.isDark} label={isToday ? 'Accuracy so far' : 'Accuracy'} value={k.diffPct != null ? signed(k.diffPct) : '–'}
            sub={k.diffPct == null ? 'Fills in once readings overlap the forecast' : `vs forecast${k.scored ? ` · ${k.inBand} of ${k.scored} slots in range` : ''}`} />
        )}
      </KpiRow>
    );
  } else {
    const full = days.filter(d => !d.partial && !d.future && d.p50 > 0);
    const a = full.reduce((t, d) => t + (d.actual ?? 0), 0);
    const f = full.reduce((t, d) => t + d.p50, 0);
    const inR = full.filter(d => d.p10 != null && d.p90 != null && d.actual! >= d.p10 && d.actual! <= d.p90).length;
    const diff = f > 0 ? Math.round(((a - f) / f) * 100) : null;
    const next = days.filter(d => d.future);
    tiles = (
      <KpiRow>
        <KpiTile isDark={p.isDark} tone="orange" label={`Generated · ${full.length} full days`} value={k1(a)} unit="kWh"
          sub={full.length ? `Avg ${k1(a / full.length)} kWh a day · forecast ${k1(f)}` : 'No full days scored yet'} />
        <KpiTile isDark={p.isDark} label="Accuracy" value={diff != null ? signed(diff) : '–'}
          sub={diff != null ? `vs forecast · ${inR} of ${full.length} days in range` : 'Nothing to compare yet'} />
        <KpiTile isDark={p.isDark} tone="teal" label={next.length === 1 ? 'Next day' : next.length ? `Next ${next.length} days` : 'Coming days'} value={next.length ? `~${k1(next.reduce((t, d) => t + d.p50, 0))}` : '–'} unit={next.length ? 'kWh' : undefined}
          sub={next.length ? next.map(d => `${day(d.ms)} ~${k1(d.p50)}`).join(' · ') : 'No forecast for the coming days yet'} />
      </KpiRow>
    );
  }

  const empty = daily ? days.every(d => !d.actual && !d.p50) : slots.length === 0 || slots.every(s => s.p50 == null && s.actual == null);
  const emptyText = daily
    ? 'No scored days yet. Days fill in once readings and the forecast overlap.'
    : isToday ? 'No forecast or readings for today yet.' : `No forecast or readings for ${day(dayMs)}.`;

  const genAt = useMemo(() => {
    const m = (p.forecast ?? []).reduce((x: string, r: any) => (r.generated_at && r.generated_at > x ? r.generated_at : x), '');
    return m ? new Date(m) : null;
  }, [p.forecast]);
  const made = genAt?.toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: IST });
  const sub = [
    lead === 'day' ? 'Day-ahead forecast (made before midnight)'
      : lead === 'auto' ? `Day-ahead up to now${made ? `, then the forecast made ${made}` : ', then the newest forecast'}`
        : made ? `Forecast made ${made}` : null,
    daily ? 'daily totals · last 7 days and the next days' : `${isToday ? 'today' : day(dayMs)} · 15-min slots`,
  ].filter(Boolean).join(' · ');

  let table: React.ReactNode = null;
  if (view === 'table') {
    const f2 = (v: number | null) => (v == null ? '—' : v.toFixed(2));
    const range = (lo: number | null, hi: number | null, d = 2) => (lo != null && hi != null ? `${lo.toFixed(d)}–${hi.toFixed(d)}` : '—');
    // 30-min value on the half hour's first 15-min row only, so the column adds up to the day
    const half = perKwOn && !daily && panelKw ? halfHourPerKw(slots, panelKw) : null;
    table = daily
      ? <Table head={['Day', 'Actual kWh', ...(perKwOn ? ['kWh per kW'] : []), 'P50 kWh', 'Range kWh', 'Δ']} rows={days.map(d => [
        `${day(d.ms)}${d.partial ? ' (so far)' : d.future ? ' (forecast)' : ''}`, d.actual == null ? '—' : d.actual.toFixed(1), ...(perKwOn ? [f2(perKwOf(d))] : []), d.p50.toFixed(1),
        range(d.p10, d.p90, 1), !d.partial && !d.future && d.p50 > 0 ? signed(Math.round((((d.actual ?? 0) - d.p50) / d.p50) * 100)) : '—'])} />
      : <Table head={isFuture ? ['Time', 'P50 kW', 'Range kW', 'Physics kW', 'GHI W/m²'] : ['Time', 'Actual kW', ...(half ? ['kWh per kW (30 min)'] : []), 'P50 kW', 'Range kW', 'Δ']}
        rows={slots.map((s, i) => (isFuture
          ? [time(s.ms), f2(s.p50), range(s.p10, s.p90), f2(s.physics), s.ghi == null ? '—' : String(Math.round(s.ghi))]
          : [time(s.ms), f2(s.actual), ...(half ? [s.ms % (2 * SLOT_MS) ? '' : f2(half[i])] : []), f2(s.p50), range(s.p10, s.p90), s.actual != null && s.p50 ? signed(Math.round(((s.actual - s.p50) / s.p50) * 100)) : '—']))} />;
  }

  const acNote = ts.some(r => r.actual_ac_kw != null) ? ' Actual is AC output, like the forecast.' : '';
  const hintBase = daily
    ? `Full days count only measured slots. ${panelKw != null ? `Per kW divides the day by ${panelKw} kW of panels. ` : ''}Click a day for 15-min detail.`
    : isFuture ? 'Forecast only. Hover a slot for the physics estimate.'
      : `${isToday ? 'The forecast before now is faded: it shows what was predicted. ' : ''}Hover a slot for the physics estimate. Drag across the chart to zoom.`;
  const hint = hintBase + (!daily && perKwOn ? ` Per kW is each half hour's kWh divided by ${panelKw} kW of panels.` : '') + (isFuture ? '' : acNote);

  return (
    <div style={{
      background: p.isDark ? 'rgba(15,23,42,0.6)' : 'rgba(255,255,255,0.85)', borderRadius: 20,
      border: `1px solid ${p.isDark ? 'rgba(148,163,184,0.15)' : 'rgba(15,159,143,0.18)'}`, overflow: 'hidden', marginBottom: 20,
      boxShadow: p.isDark ? '0 8px 32px rgba(0,0,0,0.3)' : '0 8px 32px rgba(0,0,0,0.06)',
    }}>
      <div style={{ padding: '16px 20px 14px', borderBottom: `1px solid ${p.isDark ? 'rgba(148,163,184,0.1)' : 'rgba(0,0,0,0.06)'}`, display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <div style={{ minWidth: 0 }}>
          <h3 style={{ margin: 0, fontFamily: 'Rubik, sans-serif', fontWeight: 700, fontSize: '0.95rem', color: 'var(--foreground)' }}>Solar Generation</h3>
          <p style={{ margin: '3px 0 0', fontFamily: 'Rubik, sans-serif', fontSize: '0.8125rem', color: 'var(--muted-foreground)' }}>{sub}</p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px 16px' }}>
          <div style={groupRow}>
            <span style={groupLabel}>Window</span>
            <Seg<SolarWindow> label="Window" value={win} isDark={p.isDark} onChange={w => { setWin(w); zoom.resetZoom(); }}
              options={[['day', isToday ? 'Today' : day(dayMs)], ['daily', 'Daily']]} />
          </div>
          {!daily && !isToday && (
            <div style={segWrap(p.isDark)}>
              <button type="button" onClick={() => openDay(today0)} style={segBtn(false, true, p.isDark)}>Back to today</button>
            </div>
          )}
          {hasDa && (
            <div style={groupRow}>
              <span style={groupLabel}>Forecast</span>
              <Seg<SolarLead> label="Forecast" value={lead} isDark={p.isDark} onChange={setLead}
                options={[['auto', 'Auto', 'Day-ahead up to now, the newest run ahead'], ['latest', 'Latest', 'The newest run for each slot'], ['day', 'Day-ahead', 'The forecast made before midnight']]} />
            </div>
          )}
          <Seg<'chart' | 'table'> label="View" value={view} isDark={p.isDark} onChange={setView} options={[['chart', 'Chart'], ['table', 'Table']]} />
          {!daily && view === 'chart' && (
            <div style={segWrap(p.isDark)}>
              <button type="button" aria-pressed={ghi} onClick={() => setGhi(!ghi)} style={segBtn(ghi, true, p.isDark)}>+ Sunlight (GHI)</button>
            </div>
          )}
          <ZoomResetButton visible={zoom.isZoomed} onClick={zoom.resetZoom} />
        </div>
      </div>

      <div style={{ padding: '14px 20px 16px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {!empty && tiles}
        {empty ? (
          <div style={{ padding: '40px 0', textAlign: 'center', color: 'var(--muted-foreground)', fontFamily: 'Rubik, sans-serif', fontSize: '0.875rem' }}>{emptyText}</div>
        ) : view === 'table' ? table : (
          <div>
            <ChartLegend items={legendFrom(chartData.datasets)} />
            <div style={{ height: 320, position: 'relative' }}>
            <CJLine key={`${win}-${dayMs}`} ref={zoom.chartRef} data={chartData as any} options={options} plugins={[overlay]} />
            </div>
            {hasSpans && (
              <ul aria-label="Why solar changed" style={{ listStyle: 'none', margin: '10px 0 0', padding: 0, display: 'flex', flexDirection: 'column', gap: 6, fontFamily: 'Rubik, sans-serif', fontSize: '0.8125rem' }}>
                {spans.map(({ ev }) => (
                  <li key={ev.start + ev.kind} style={{ display: 'flex', gap: 8, alignItems: 'baseline' }}>
                    <span aria-hidden style={{ flex: '0 0 auto', width: 16, height: 16, borderRadius: 8, background: EVENT_COLOR[ev.kind] ?? '#8A92A0', color: '#fff', fontSize: 10, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{EVENT_GLYPH[ev.kind] ?? '?'}</span>
                    <span style={{ fontFamily: 'Fira Code, monospace', color: 'var(--muted-foreground)', flex: '0 0 auto' }}>{time(Date.parse(ev.start))}{ev.end ? `–${time(Date.parse(ev.end))}` : '+'}</span>
                    <span><strong>{ev.title}</strong>{ev.staff ? ` · ${ev.staff.detail}` : ''}{ev.staff?.incident_id ? ` · Incident #${ev.staff.incident_id} (Events tab)` : ''}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--muted-foreground)', fontFamily: 'Rubik, sans-serif' }}>{hint}</p>
      </div>
    </div>
  );
};

export default SolarCard;
