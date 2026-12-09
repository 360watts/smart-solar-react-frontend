import React, { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { apiService } from '../../../../services/api';
import { SectionCard, LoadingBlock } from '../sections/shared';
import { DeviceTable, type DeviceRow } from './DevicesTab';
import { Notice, Pill, useTokens } from './ui';

type WindowKey = 'day' | '7d' | '30d';
interface Report {
  date: string; narrative: string; narrative_at: string | null; built_at: string;
  flags: { headline?: string; color?: string; items?: string[] };
  data: Record<WindowKey, { start: string; end: string; devices: DeviceRow[];
    electrical: { meters: { name: string; checks: { type: string; severity: string; text: string }[] }[];
                  gateway: { checks: { type: string; severity: string; text: string }[] } | null } }>;
}

const WINDOW_LABEL: Record<WindowKey, string> = { day: 'That day', '7d': 'Last 7 days', '30d': 'Last 30 days' };
// Slack emoji codes in the headline come from the shared site report text.
const cleanHeadline = (s?: string) => (s ?? '').replace(/:[a-z_]+:\s*/g, '').replace(/\*/g, '');

export default function DailyReportTab({ siteId, onOpenDevice }: { siteId: string | null; onOpenDevice: (row: DeviceRow) => void }) {
  const tokens = useTokens();
  const [dates, setDates] = useState<{ date: string; has_narrative: boolean }[] | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [win, setWin] = useState<WindowKey>('day');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!siteId) return;
    let cancelled = false;
    setDates(null); setPicked(null); setReport(null); setError(null);
    apiService.getDailyReports(siteId)
      .then(r => { if (cancelled) return; setDates(r.reports); setPicked(r.reports[0]?.date ?? null); })
      .catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load reports'); });
    return () => { cancelled = true; };
  }, [siteId]);

  useEffect(() => {
    if (!siteId || !picked) return;
    let cancelled = false;
    setReport(null);
    apiService.getDailyReport(siteId, picked)
      .then(r => { if (!cancelled) setReport(r); })
      .catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load the report'); });
    return () => { cancelled = true; };
  }, [siteId, picked]);

  if (!siteId) return <Notice>Daily reports are per site. This device has no site.</Notice>;
  if (error) return <Notice tone="bad">{error}</Notice>;
  if (!dates) return <LoadingBlock height={200} />;
  if (!dates.length) return <Notice>No daily report yet. The backend builds one each morning for the previous day (daily-ops).</Notice>;

  const w = report?.data?.[win];
  const elecChecks = w ? [
    ...w.electrical.meters.flatMap(m => m.checks.map(c => ({ ...c, who: m.name }))),
    ...(w.electrical.gateway?.checks ?? []).map(c => ({ ...c, who: 'Inverter' })),
  ] : [];
  const tone = report?.flags?.color === 'good' ? 'good' : report?.flags?.color === 'critical' ? 'bad' : 'warning';

  return (
    <>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 16 }}>
        <span style={{ fontSize: '0.82rem', color: tokens.textMuted, fontWeight: 600 }}>Report for</span>
        <select value={picked ?? ''} onChange={e => setPicked(e.target.value)}
                style={{ background: tokens.surface, color: tokens.text, border: `1px solid ${tokens.border}`, borderRadius: 8, padding: '6px 10px', fontWeight: 600 }}>
          {dates.map(d => <option key={d.date} value={d.date}>{d.date}{d.has_narrative ? '' : ' (no analysis yet)'}</option>)}
        </select>
        <div style={{ display: 'flex', gap: 2, padding: 2, borderRadius: 8, background: tokens.surfaceMuted, marginLeft: 'auto' }}>
          {(Object.keys(WINDOW_LABEL) as WindowKey[]).map(k => (
            <button key={k} onClick={() => setWin(k)} style={{
              border: 'none', borderRadius: 6, cursor: 'pointer', padding: '6px 12px', fontSize: '0.78rem', fontWeight: 600,
              background: win === k ? tokens.surface : 'transparent', color: win === k ? tokens.text : tokens.textMuted,
            }}>{WINDOW_LABEL[k]}</button>
          ))}
        </div>
      </div>

      {!report ? <LoadingBlock height={260} /> : (
        <>
          <SectionCard title="Summary" subtitle={`Built ${new Date(report.built_at).toLocaleString('en-IN')}`}>
            <Notice tone={tone}>{cleanHeadline(report.flags?.headline)}</Notice>
            {(report.flags?.items ?? []).map((t, i) => (
              <div key={i} style={{ fontSize: '0.86rem', padding: '4px 0' }}>• {t}</div>
            ))}
          </SectionCard>

          <SectionCard title="Analysis"
                       subtitle={report.narrative_at ? `Written ${new Date(report.narrative_at).toLocaleString('en-IN')} by the morning analysis job` : 'Not written yet: the morning analysis job adds it'}>
            {report.narrative
              ? <div className="analytics-markdown" style={{ fontSize: '0.9rem', lineHeight: 1.55 }}>
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{report.narrative}</ReactMarkdown>
                </div>
              : <Notice>No analysis for this day yet.</Notice>}
          </SectionCard>

          {w && (
            <>
              <SectionCard title={`Devices — ${WINDOW_LABEL[win].toLowerCase()}`}
                           subtitle={`${new Date(w.start).toLocaleDateString('en-IN')} – ${new Date(w.end).toLocaleDateString('en-IN')}`}>
                <DeviceTable rows={w.devices} onOpen={onOpenDevice} />
              </SectionCard>
              <SectionCard title={`Electrical checks — ${WINDOW_LABEL[win].toLowerCase()}`}>
                {elecChecks.length === 0 ? <Notice tone="good">No electrical problems found.</Notice> : elecChecks.map((c, i) => (
                  <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'baseline', padding: '4px 0' }}>
                    <Pill tone={c.severity}>{c.type.replace('_', ' ')}</Pill>
                    <span style={{ fontSize: '0.86rem' }}><b>{c.who}:</b> {c.text}</span>
                  </div>
                ))}
              </SectionCard>
            </>
          )}
        </>
      )}
    </>
  );
}
