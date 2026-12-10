import React, { useMemo } from 'react';
import { Line } from 'react-chartjs-2';
import type { ChartOptions } from 'chart.js';
import { SectionCard, StatRow, StatTile, useChartZoomState, ZoomResetButton } from '../sections/shared';
import { createDragZoomPlugins } from '../../../../shared/components/SiteDataPanel/chartUtils';
import { fmtAgo, fmtMinutes } from '../scope';
import { fmtStamp as t } from '../ist';
import { Notice, Table, Td, useTokens } from './ui';

// Plug states come from the backend: 'switched off after use' | 'dropped while in use' | 'unknown'.
export interface Why {
  state: string; at: string; power_cut: boolean; only_this: boolean | null; // null: no other devices to compare
  poller: { wifi_signal_dbm: number | null; under_voltage: boolean | null } | null;
  last: { timestamp: string; power_w: number | null; switch_on: boolean | null }[];
  others: { kind: string; id: number; name: string; reporting: boolean; expected?: boolean }[];
}
export interface Drops {
  list: { start: string; back: string | null; minutes: number; state_before: string }[];
  count: number; in_use_count: number; silent_pct: number; trend: string | null;
  recent?: number; // in_use_count and trend cover only the last `recent` silences
}

const STATE_WORDS: Record<string, string> = {
  'switched off after use': 'Switched off after use',
  'dropped while in use': 'Dropped while in use',
  unknown: "Couldn't tell",
};
const stateWord = (s: string) => STATE_WORDS[s] ?? s;

export function SilentBanner({ name, since, onBack }: { name: string; since: string; onBack: () => void }) {
  const old = Date.now() - new Date(since).getTime() >= 86_400_000;
  return (
    <Notice tone="warn">
      <b>{name} has been silent since {t(since)}{old ? ` (${fmtAgo(since)})` : ''}.</b> You are looking at the stretch just before that last reading.{' '}
      <button type="button" onClick={onBack} style={{ border: 'none', background: 'none', color: 'inherit', textDecoration: 'underline', cursor: 'pointer', fontWeight: 700 }}>Back to the current window</button>
    </Notice>
  );
}

export function WhyStopped({ why }: { why: Why }) {
  const tokens = useTokens();
  const verdict = [
    why.only_this == null ? 'No other devices at this site to compare.'
      : why.only_this ? 'Only this device went silent.' : 'Other devices went silent at the same time.',
    why.power_cut ? 'There was a power cut then.' : 'There was no power cut then.',
    why.state === 'switched off after use' ? 'It was using no power at its last reading, so it was most likely switched off after use. That is normal: the home powers plugs off between uses.'
      : why.state === 'dropped while in use' ? 'It was still using power at its last reading, so it dropped while in use.'
      : "We can't tell whether it was in use.",
    why.poller ? `The poller's Wi-Fi signal${why.poller.wifi_signal_dbm == null ? '' : ` was ${why.poller.wifi_signal_dbm} dBm`}${why.poller.under_voltage ? `${why.poller.wifi_signal_dbm == null ? ': it' : ' and it'} reported low power supply` : ''}.` : '',
  ].filter(Boolean).join(' ');
  return (
    <SectionCard title="Why it stopped" subtitle={`Last reading ${t(why.at)}`}>
      <p style={{ margin: '0 0 12px', fontSize: '0.9rem' }}>{verdict}</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
        {why.last.length > 0 && (
          <div style={{ flex: '1 1 380px', minWidth: 0 }}>
            <Table head={['Time', 'Power', 'Switch']}>
              {why.last.map(r => <tr key={r.timestamp}><Td left>{t(r.timestamp)}</Td><Td>{r.power_w == null ? '—' : `${Math.round(r.power_w)} W`}</Td><Td>{r.switch_on == null ? '—' : r.switch_on ? 'on' : 'off'}</Td></tr>)}
            </Table>
          </div>
        )}
        {why.others.length > 0 && (
          <div style={{ flex: '1 1 380px', minWidth: 0 }}>
            <Table head={['Other devices at that moment', 'Sending data']}>
              {why.others.map(o => <tr key={`${o.kind}${o.id}`}><Td left>{o.name}</Td><Td color={o.reporting ? tokens.success : o.expected === false ? undefined : tokens.danger}>{o.reporting ? 'yes' : o.expected === false ? 'no (already silent before)' : 'no'}</Td></tr>)}
            </Table>
          </div>
        )}
      </div>
    </SectionCard>
  );
}

/** Silences by IST hour of day they started; in-use drops shown darker. */
export function silenceHours(list: Drops['list']): { all: number; inUse: number }[] {
  const out = Array.from({ length: 24 }, () => ({ all: 0, inUse: 0 }));
  for (const d of list) {
    const h = Number(new Date(d.start).toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false })) % 24;
    out[h].all += 1;
    if (d.state_before === 'dropped while in use') out[h].inUse += 1;
  }
  return out;
}

function SilenceHours({ list }: { list: Drops['list'] }) {
  const tokens = useTokens();
  const hours = silenceHours(list);
  const top = Math.max(1, ...hours.map(h => h.all));
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ fontSize: '0.78rem', color: tokens.textMuted, marginBottom: 6 }}>When the silences started (IST hour) · darker = dropped while in use</div>
      <div role="img" aria-label="Silences by hour of day" style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: 70 }}>
        {hours.map((h, i) => (
          <div key={i} title={`${String(i).padStart(2, '0')}:00 — ${h.all} silences, ${h.inUse} in use`} style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', height: '100%' }}>
            <div style={{ height: `${((h.all - h.inUse) / top) * 100}%`, background: tokens.surfaceMuted, borderRadius: '2px 2px 0 0' }} />
            <div style={{ height: `${(h.inUse / top) * 100}%`, background: tokens.danger, opacity: 0.8 }} />
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: tokens.textDim, fontFamily: 'Fira Code, monospace' }}>
        <span>00</span><span>06</span><span>12</span><span>18</span><span>23</span>
      </div>
    </div>
  );
}

export function Pattern({ drops }: { drops: Drops }) {
  const capped = drops.recent != null && drops.count > drops.recent;
  return (
    <SectionCard title="Is it a pattern?" subtitle="Times it was silent for 15 minutes or more, last 30 days">
      <StatRow>
        <StatTile label="Dropped while in use" value={String(drops.in_use_count)}
                  sub={`${drops.count} silent spells in all${capped ? `; counted over the last ${drops.recent}` : ''}`} />
        <StatTile label="Silent, last 30 days" value={`${drops.silent_pct}%`} sub="of the time" />
        <StatTile label="Trend" value={drops.trend ?? '—'} sub={drops.trend ? 'based on the last in-use drops' : 'needs 3 or more drops'} />
      </StatRow>
      {drops.list.length >= 3 && <SilenceHours list={drops.list} />}
      {drops.list.length > 0 && (
        <Table head={['Went silent', 'Came back', 'Silent for', 'Just before']}>
          {drops.list.slice().reverse().map(d => (
            <tr key={d.start}><Td left>{t(d.start)}</Td><Td>{d.back ? t(d.back) : 'not back yet'}</Td><Td>{fmtMinutes(d.minutes)}</Td><Td>{stateWord(d.state_before)}</Td></tr>
          ))}
        </Table>
      )}
    </SectionCard>
  );
}

export function PowerSeries({ series }: { series: { t: string; w: number | null }[] }) {
  const zoom = useChartZoomState();
  // Built once per mount: new options on a re-render would wipe the zoom.
  const options = useMemo<ChartOptions<'line'>>(() => ({
    responsive: true, maintainAspectRatio: false, animation: false,
    interaction: { mode: 'index', intersect: false },
    plugins: { legend: { display: false }, zoom: createDragZoomPlugins(() => zoom.onZoomComplete.current()) } as any,
    scales: { x: { ticks: { maxTicksLimit: 8, maxRotation: 0, font: { size: 10 } } }, y: { ticks: { font: { size: 10 } } } },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), []);
  const data = useMemo(() => ({ labels: series.map(p => t(p.t)), datasets: [{ label: 'W', data: series.map(p => p.w), borderColor: '#1d4ed8', borderWidth: 1.4, pointRadius: 0, spanGaps: false, normalized: true }] }), [series]);
  if (!series.length) return null;
  return (
    <SectionCard title="Power" subtitle="5-minute average · drag or Ctrl+scroll to zoom" action={<ZoomResetButton visible={zoom.isZoomed} onClick={zoom.resetZoom} />}>
      <div style={{ height: 180 }}>
        <Line ref={zoom.chartRef} data={data} options={options} />
      </div>
    </SectionCard>
  );
}
