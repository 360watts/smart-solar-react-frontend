// The gateway reads the inverter: its drill-down ends with the site's live energy flow.
// Window totals, strings, battery and forecast live in the Energy & inverter tab (one source: GET /analytics/energy/).
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiService } from '../../../services/api';
import EnergyFlowSnapshot from './sections/EnergyFlowSnapshot';
import { LoadingBlock } from './sections/shared';
import type { Range } from './scope';
import type { AnalyticsSite, TelemetryRow } from './types';
import { Notice, useTokens } from './tabs/ui';

interface SiteData { telemetry: TelemetryRow[]; smartDevices: any[]; ctReading: any | null }

export default function SiteSections({ site, range }: { site: AnalyticsSite; range: Range }) {
  const tokens = useTokens();
  const [data, setData] = useState<SiteData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const siteId = site.site_id;
  // Only the newest row is drawn, so read the last hour of the window, not all of it.
  const endIso = range.end.toISOString();
  const startIso = new Date(Math.max(range.start.getTime(), range.end.getTime() - 3_600_000)).toISOString();

  // No polling: the window is fixed until the user picks another, so a refetch returns the same rows.
  useEffect(() => {
    let cancelled = false;
    setData(null); setError(null);
    Promise.all([
      apiService.getSiteTelemetry(siteId, { start_date: startIso, end_date: endIso, aggregate: '5min' }).catch(() => []),
      apiService.getStaffOverview(siteId).catch(() => null),
    ]).then(([telemetry, overview]) => {
      if (cancelled) return;
      setData({
        telemetry: Array.isArray(telemetry) ? telemetry : [],
        smartDevices: Array.isArray(overview?.smart_devices) ? overview.smart_devices : [],
        ctReading: overview?.energy_meter_latest ?? null,
      });
    }).catch(err => { if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load the energy flow'); });
    return () => { cancelled = true; };
  }, [siteId, startIso, endIso]);

  if (error) return <Notice tone="bad">{error}</Notice>;
  if (!data) return <LoadingBlock height={260} />;

  return (
    <EnergyFlowSnapshot siteId={siteId} telemetry={data.telemetry} smartDevices={data.smartDevices} ctReading={data.ctReading}
      action={<Link to={`/analytics?site=${encodeURIComponent(siteId)}&tab=energy`} style={{ fontSize: '0.82rem', fontWeight: 700, color: tokens.primary }}>Energy &amp; inverter →</Link>} />
  );
}
