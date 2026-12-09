import React, { useEffect, useState } from 'react';
import { apiService } from '../../../../services/api';
import { cached } from '../fetchCache';
import { SectionCard, LoadingBlock, StatRow, StatTile } from '../sections/shared';
import { deviceStatus, summarise, windowStrip } from '../devicesModel';
import { coverageTone, fmtAgo, fmtMinutes, fmtPct, type Range, type Scope } from '../scope';
import type { AnalyticsSite, AnalyticsWindow } from '../types';
import DeviceDrilldown from './DeviceDrilldown';
import { Notice, Pill, Table, Td, toneColors, useTokens } from './ui';

export interface DeviceRow {
  key: string; kind: 'gateway' | 'meter' | 'plug'; id: number; name: string; serial: string; model: string | null;
  firmware: string | null; site_id: string | null; online: boolean; basis_note: string | null;
  coverage_pct: number; longest_gap_min: number; samples_per_bucket: number;
  heatmap: { day: string; hours: number[] }[]; lag_s: number | null; interval_s: number | null;
  last_reading_at: string | null; buckets_seen?: number; silent_since?: string | null; silent_state?: string | null; heartbeats?: number; rssi_median?: number | null; rssi_min?: number | null;
  free_heap_min?: number | null; reboots?: number; events?: Record<string, number>;
  incidents?: { total: number; open: number; by_type: Record<string, number> };
}

function Strip({ cells }: { cells: number[] }) {
  const tokens = useTokens();
  return (
    <div title="The window, left to right: one cell per hour (or merged hours)" style={{ display: 'flex', height: 10, minWidth: 140, borderRadius: 3, overflow: 'hidden', gap: 1 }}>
      {cells.map((pct, i) => (
        <div key={i} style={{ flex: 1, background: pct === 0 ? tokens.surfaceMuted : tokens.primary, opacity: pct === 0 ? 1 : 0.35 + pct / 155 }} />
      ))}
    </div>
  );
}

export function DeviceTable({ rows, onOpen }: { rows: DeviceRow[]; onOpen?: (row: DeviceRow) => void }) {
  const tokens = useTokens();
  const sorted = [...rows].sort((a, b) => deviceStatus(a).rank - deviceStatus(b).rank);
  return (
    <Table head={['Device', 'Status', 'Data in window', 'Longest gap', 'Interval', 'Lag', 'Signal', 'Restarts', 'Last data']} maxHeight={560}>
      {sorted.map(r => {
        const st = deviceStatus(r);
        const plug = r.kind === 'plug';
        return (
          <tr key={r.key} onClick={() => onOpen?.(r)} style={{ cursor: 'pointer' }}
              onMouseEnter={e => (e.currentTarget.style.background = tokens.surfaceMuted)}
              onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
            <Td left>
              <div style={{ fontWeight: 700 }}>{r.name}</div>
              <div style={{ color: tokens.textDim, fontSize: '0.75rem' }}>{r.kind}{r.firmware ? ` · fw ${r.firmware}` : ''} · {r.serial}</div>
            </Td>
            <Td><Pill tone={st.tone}>{st.label}</Pill></Td>
            <Td title={r.basis_note ?? undefined}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'flex-end' }}>
                <Strip cells={windowStrip(r.heatmap)} />
                <span style={{ minWidth: 48, color: !plug && r.coverage_pct < 75 ? toneColors(tokens, coverageTone(r.coverage_pct)).fg : tokens.textMuted }}>{fmtPct(r.coverage_pct)}{r.basis_note ? '*' : ''}</span>
              </div>
            </Td>
            <Td color={!plug && r.longest_gap_min >= 30 ? tokens.warning : undefined}>{plug ? '—' : fmtMinutes(r.longest_gap_min)}</Td>
            <Td>{r.interval_s == null ? '—' : `${r.interval_s} s`}</Td>
            <Td color={(r.lag_s ?? 0) > 60 ? tokens.warning : undefined}>{r.lag_s == null ? '—' : `${r.lag_s} s`}</Td>
            <Td color={(r.rssi_min ?? 100) < 30 ? tokens.warning : undefined}>{r.rssi_median == null ? '—' : `${r.rssi_median}%`}</Td>
            <Td color={(r.reboots ?? 0) >= 3 ? tokens.warning : undefined}>{r.reboots ?? '—'}</Td>
            <Td>{fmtAgo(r.last_reading_at)}</Td>
          </tr>
        );
      })}
    </Table>
  );
}

export default function DevicesTab({ scope, range, win, site, onOpenDevice }: {
  scope: Scope; range: Range; win: AnalyticsWindow; site: AnalyticsSite | null; onOpenDevice: (row: DeviceRow) => void;
}) {
  const tokens = useTokens();
  const [rows, setRows] = useState<DeviceRow[] | null>(null);
  const [onlyAttention, setOnlyAttention] = useState(false);
  const seg = (on: boolean): React.CSSProperties => ({
    border: `1px solid ${tokens.border}`, borderRadius: 8, padding: '5px 10px', cursor: 'pointer', fontSize: '0.78rem', fontWeight: 700,
    background: on ? tokens.surfaceMuted : 'transparent', color: on ? tokens.text : tokens.textMuted,
  });
  const [error, setError] = useState<string | null>(null);
  const startIso = range.start.toISOString();
  const endIso = range.end.toISOString();

  useEffect(() => {
    if (scope.kind !== 'site') return;
    let cancelled = false;
    setRows(null); setError(null);
    cached(`devices:${scope.siteId}:${startIso}:${endIso}`, () => apiService.getAnalyticsDevices({ siteId: scope.siteId! }, startIso, endIso))
      .then(r => { if (!cancelled) setRows(r.devices ?? []); })
      .catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load devices'); });
    return () => { cancelled = true; };
  }, [scope, startIso, endIso]);

  if (scope.kind === 'plug') return <DeviceDrilldown key={`plug:${scope.plugId}`} kind="plug" deviceId={scope.plugId} range={range} win={win} site={site} />;
  if (scope.kind === 'device') return <DeviceDrilldown key={`device:${scope.deviceId}`} kind="device" deviceId={scope.deviceId} range={range} win={win} site={site} />;
  if (error) return <Notice tone="bad">{error}</Notice>;
  if (!rows) return <LoadingBlock height={260} />;

  const notes = Array.from(new Set(rows.map(r => r.basis_note).filter(Boolean)));
  const sum = summarise(rows);
  const shown = onlyAttention ? rows.filter(r => deviceStatus(r).rank <= 1) : rows;
  return (
    <>
      <StatRow>
        <StatTile label="Reporting" value={`${sum.reporting} of ${sum.total}`}
                  sub={[sum.offAfterUse && `${sum.offAfterUse} off after use`, sum.silent && `${sum.silent} silent`].filter(Boolean).join(' · ') || 'all sending'}
                  accent={sum.silent ? tokens.danger : undefined} />
        <StatTile label="Gateway & meter data" value={fmtPct(sum.avgCoverage)} sub="share of 5-min slots received"
                  accent={sum.avgCoverage != null && sum.avgCoverage < 75 ? tokens.warning : undefined} />
        <StatTile label="Longest gap" value={sum.longestGap ? fmtMinutes(sum.longestGap.min) : '—'} sub={sum.longestGap?.name} />
        <StatTile label="Restarts" value={String(sum.restarts)} accent={sum.restarts >= 3 ? tokens.warning : undefined} />
        <StatTile label="Open incidents" value={String(sum.openIncidents)} accent={sum.openIncidents ? tokens.warning : undefined} />
      </StatRow>
      <SectionCard
        title="Devices"
        subtitle="Problems first. Click a row for its detail. Strip = the window left to right; empty = nothing received (normal for a plug that is switched off)."
        action={
          <div style={{ display: 'flex', gap: 4 }}>
            <button type="button" onClick={() => setOnlyAttention(false)} style={seg(!onlyAttention)}>All {rows.length}</button>
            <button type="button" onClick={() => setOnlyAttention(true)} style={seg(onlyAttention)}>Needs attention {sum.attention}</button>
          </div>
        }
      >
        {rows.length === 0 ? <Notice>No active devices at this site.</Notice>
          : shown.length === 0 ? <Notice tone="good">Nothing needs attention in this window.</Notice>
          : <DeviceTable rows={shown} onOpen={onOpenDevice} />}
        {notes.map(n => <div key={n} style={{ marginTop: 10, fontSize: '0.78rem', opacity: 0.75 }}>* {n}</div>)}
      </SectionCard>
    </>
  );
}
