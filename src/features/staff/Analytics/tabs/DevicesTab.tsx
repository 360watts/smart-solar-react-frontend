import React, { useEffect, useState } from 'react';
import { apiService } from '../../../../services/api';
import { SectionCard, LoadingBlock } from '../sections/shared';
import { coverageTone, fmtAgo, fmtMinutes, fmtNum, fmtPct, type Range, type Scope } from '../scope';
import type { AnalyticsSite, AnalyticsWindow } from '../types';
import DeviceDrilldown from './DeviceDrilldown';
import { Heatmap, Notice, Pill, Table, Td, useTokens } from './ui';

export interface DeviceRow {
  key: string; kind: 'gateway' | 'meter' | 'plug'; id: number; name: string; serial: string; model: string | null;
  firmware: string | null; site_id: string | null; online: boolean; basis_note: string | null;
  coverage_pct: number; longest_gap_min: number; samples_per_bucket: number;
  heatmap: { day: string; hours: number[] }[]; lag_s: number | null; interval_s: number | null;
  last_reading_at: string | null; buckets_seen?: number; silent_since?: string | null; heartbeats?: number; rssi_median?: number | null; rssi_min?: number | null;
  free_heap_min?: number | null; reboots?: number; events?: Record<string, number>;
  incidents?: { total: number; open: number; by_type: Record<string, number> };
}

export function DeviceTable({ rows, onOpen }: { rows: DeviceRow[]; onOpen?: (row: DeviceRow) => void }) {
  const tokens = useTokens();
  return (
    <Table head={['Device', 'Firmware', 'Coverage', 'Longest gap', 'Samples / 5 min', 'Interval', 'Lag', 'Reboots', 'RSSI', 'Incidents', 'Last data', 'Silent since']}>
      {rows.map(r => (
        <React.Fragment key={r.key}>
          <tr
            onClick={() => onOpen?.(r)}
            style={{ cursor: 'pointer' }}
            onMouseEnter={e => (e.currentTarget.style.background = tokens.surfaceMuted)}
            onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
          >
            <Td left>
              <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 4, marginRight: 8, background: r.online ? tokens.success : tokens.danger }} />
              <b>{r.name}</b>{' '}
              <span style={{ color: tokens.textDim, fontSize: '0.75rem' }}>{r.kind} · {r.serial}</span>
            </Td>
            <Td>{r.firmware ?? '—'}</Td>
            <Td title={r.basis_note ?? undefined}><Pill tone={coverageTone(r.coverage_pct)}>{fmtPct(r.coverage_pct)}{r.basis_note ? '*' : ''}</Pill></Td>
            <Td color={r.longest_gap_min >= 30 ? tokens.warning : undefined}>{fmtMinutes(r.longest_gap_min)}</Td>
            <Td>{fmtNum(r.samples_per_bucket)}</Td>
            <Td>{r.interval_s == null ? '—' : `${r.interval_s} s`}</Td>
            <Td color={(r.lag_s ?? 0) > 60 ? tokens.warning : undefined}>{r.lag_s == null ? '—' : `${r.lag_s} s`}</Td>
            <Td color={(r.reboots ?? 0) >= 3 ? tokens.warning : undefined}>{r.reboots ?? '—'}</Td>
            <Td>{r.rssi_median == null ? '—' : `${r.rssi_median}% (min ${r.rssi_min})`}</Td>
            <Td color={(r.incidents?.open ?? 0) > 0 ? tokens.warning : undefined}>
              {r.incidents ? `${r.incidents.total}${r.incidents.open ? ` (${r.incidents.open} open)` : ''}` : '—'}
            </Td>
            <Td>{fmtAgo(r.last_reading_at)}</Td>
            <Td color={r.silent_since ? tokens.warning : undefined}>{r.silent_since ? fmtAgo(r.silent_since) : '—'}</Td>
          </tr>
        </React.Fragment>
      ))}
    </Table>
  );
}

export default function DevicesTab({ scope, range, win, site, onOpenDevice }: {
  scope: Scope; range: Range; win: AnalyticsWindow; site: AnalyticsSite | null; onOpenDevice: (row: DeviceRow) => void;
}) {
  const [rows, setRows] = useState<DeviceRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const startIso = range.start.toISOString();
  const endIso = range.end.toISOString();

  useEffect(() => {
    if (scope.kind !== 'site') return;
    let cancelled = false;
    setRows(null); setError(null);
    apiService.getAnalyticsDevices({ siteId: scope.siteId }, startIso, endIso)
      .then(r => { if (!cancelled) setRows(r.devices ?? []); })
      .catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load devices'); });
    return () => { cancelled = true; };
  }, [scope, startIso, endIso]);

  if (scope.kind === 'plug') return <DeviceDrilldown key={`plug:${scope.plugId}`} kind="plug" deviceId={scope.plugId} range={range} win={win} site={site} />;
  if (scope.kind === 'device') return <DeviceDrilldown key={`device:${scope.deviceId}`} kind="device" deviceId={scope.deviceId} range={range} win={win} site={site} />;
  if (error) return <Notice tone="bad">{error}</Notice>;
  if (!rows) return <LoadingBlock height={260} />;

  const notes = Array.from(new Set(rows.map(r => r.basis_note).filter(Boolean)));
  return (
    <>
      <SectionCard
        title="Devices at this site"
        subtitle="Coverage = share of 5-minute slots with data. Click a gateway or meter for its full analysis (a gateway's includes its inverter's energy and solar); click a plug for its power, why it stopped and whether it is a pattern."
      >
        {rows.length === 0 ? <Notice>No active devices at this site.</Notice> : <DeviceTable rows={rows} onOpen={onOpenDevice} />}
        {notes.map(n => <div key={n} style={{ marginTop: 10, fontSize: '0.78rem', opacity: 0.75 }}>* {n}</div>)}
      </SectionCard>
      {rows.filter(r => r.kind !== 'plug').map(r => (
        <SectionCard key={r.key} title={`${r.name} — coverage by hour (IST)`} subtitle="Red = no data in that hour">
          <Heatmap days={r.heatmap} />
        </SectionCard>
      ))}
    </>
  );
}
