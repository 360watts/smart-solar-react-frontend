import React, { useEffect, useState } from 'react';
import { apiService } from '../../../../services/api';
import { SectionCard, LoadingBlock } from '../sections/shared';
import type { Range, Scope } from '../scope';
import SiteSections from '../SiteSections';
import type { AnalyticsSite, AnalyticsWindow } from '../types';
import { Notice, Pill, Table, Td, useTokens } from './ui';

type Stat = { min: number; avg: number; max: number } | null;
interface Check { type: string; severity: string; phase?: string; text: string }
interface MeterBlock {
  id: number; name: string; serial: string;
  phases: Record<string, Record<string, Stat>>; checks: Check[];
  calibration?: Record<string, number>;
  phase_map?: Record<string, { best: string; scores: Record<string, number> }>;
}
interface Electrical {
  meters: MeterBlock[];
  gateway: { phases: Record<string, { voltage: Stat; current: Stat }>; frequency: Stat; checks: Check[] } | null;
}

const PH = ['l1', 'l2', 'l3'];
const QTY: [string, string, number][] = [
  ['voltage', 'Voltage (V)', 1], ['current', 'Current (A)', 2], ['active_power', 'Power (W)', 0],
  ['power_factor', 'PF', 2], ['frequency', 'Freq (Hz)', 2],
];
const fmt = (s: Stat, d: number) => (s ? `${s.min.toFixed(d)} / ${s.avg.toFixed(d)} / ${s.max.toFixed(d)}` : '—');

function Checks({ checks }: { checks: Check[] }) {
  if (!checks.length) return <Notice tone="good">No problems found in this window.</Notice>;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
      {checks.map((c, i) => (
        <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'baseline' }}>
          <Pill tone={c.severity}>{c.type.replace('_', ' ')}</Pill>
          <span style={{ fontSize: '0.86rem' }}>{c.text}</span>
        </div>
      ))}
    </div>
  );
}

export default function ElectricalTab({ scope, range, win, site }: {
  scope: Scope; range: Range; win: AnalyticsWindow; site: AnalyticsSite | null;
}) {
  const tokens = useTokens();
  const [data, setData] = useState<Electrical | null>(null);
  const [error, setError] = useState<string | null>(null);
  const startIso = range.start.toISOString();
  const endIso = range.end.toISOString();

  useEffect(() => {
    let cancelled = false;
    setData(null); setError(null);
    const q = scope.kind === 'site' ? { siteId: scope.siteId } : { deviceId: scope.deviceId };
    apiService.getAnalyticsElectrical(q, startIso, endIso)
      .then(r => { if (!cancelled) setData(r); })
      .catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load electrical data'); });
    return () => { cancelled = true; };
  }, [scope, startIso, endIso]);

  if (error) return <Notice tone="bad">{error}</Notice>;
  if (!data) return <LoadingBlock height={300} />;
  if (!data.meters.length && !data.gateway) return <Notice>No electrical data for this scope and window.</Notice>;

  return (
    <>
      {data.meters.map(m => (
        <SectionCard key={m.id} title={`${m.name} · ${m.serial}`}
                     subtitle="Per phase, 5-minute averages: min / avg / max. Checks compare the meter with itself and with the inverter.">
          <Checks checks={m.checks} />
          <Table head={['Quantity', ...PH.map(p => p.toUpperCase())]}>
            {QTY.map(([k, label, d]) => (
              <tr key={k}>
                <Td left>{label}</Td>
                {PH.map(p => <Td key={p}>{fmt(m.phases?.[p]?.[k] ?? null, d)}</Td>)}
              </tr>
            ))}
            {m.calibration && Object.keys(m.calibration).length > 0 && (
              <tr>
                <Td left>Voltage ÷ inverter</Td>
                {PH.map(p => {
                  const r = m.calibration?.[p];
                  return <Td key={p} color={r != null && Math.abs(r - 1) > 0.03 ? tokens.warning : undefined}>{r == null ? '—' : `${r.toFixed(3)}×`}</Td>;
                })}
              </tr>
            )}
            {m.phase_map && Object.keys(m.phase_map).length > 0 && (
              <tr>
                <Td left>Current follows inverter</Td>
                {PH.map(p => {
                  const pm = m.phase_map?.[p];
                  return (
                    <Td key={p} color={pm && pm.best !== p ? tokens.warning : undefined}
                        title={pm ? Object.entries(pm.scores).map(([k, v]) => `${k.toUpperCase()} r=${v}`).join(', ') : undefined}>
                      {pm ? `${pm.best.toUpperCase()} (r ${pm.scores[pm.best]})` : '—'}
                    </Td>
                  );
                })}
              </tr>
            )}
          </Table>
        </SectionCard>
      ))}
      {data.gateway && (
        <SectionCard title="Inverter / grid side" subtitle="Site inverter readings, 5-minute averages: min / avg / max">
          <Checks checks={data.gateway.checks} />
          <Table head={['Quantity', ...PH.map(p => p.toUpperCase())]}>
            <tr><Td left>Voltage (V)</Td>{PH.map(p => <Td key={p}>{fmt(data.gateway!.phases[p]?.voltage ?? null, 1)}</Td>)}</tr>
            <tr><Td left>Current (A)</Td>{PH.map(p => <Td key={p}>{fmt(data.gateway!.phases[p]?.current ?? null, 2)}</Td>)}</tr>
          </Table>
          <div style={{ marginTop: 10, fontSize: '0.84rem', color: tokens.textMuted }}>Grid frequency: {fmt(data.gateway.frequency, 2)} Hz</div>
        </SectionCard>
      )}
      {/* Grid outages and power quality come from the same inverter readings, so they sit with the gateway. */}
      {data.gateway && site && <SiteSections site={site} range={range} win={win} group="grid" />}
    </>
  );
}
