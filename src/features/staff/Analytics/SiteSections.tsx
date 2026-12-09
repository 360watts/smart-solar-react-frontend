// The gateway's inverter telemetry (site-level), shown with the gateway it comes from (2026-12-09):
// 'energy' = Energy Flow + Performance + Solar Resource + Utilization, in the gateway's drill-down (Devices tab);
// 'grid' = Grid Reliability + Power Quality, under the inverter/grid card (Electrical tab).
import React, { useCallback, useEffect, useState } from 'react';
import { apiService } from '../../../services/api';
import EnergyFlowSnapshot from './sections/EnergyFlowSnapshot';
import PerformanceSection from './sections/PerformanceSection';
import GridReliabilitySection from './sections/GridReliabilitySection';
import PowerQualitySection from './sections/PowerQualitySection';
import SolarResourceSection from './sections/SolarResourceSection';
import UtilizationSection from './sections/UtilizationSection';
import { LoadingBlock } from './sections/shared';
import type { Range } from './scope';
import type { AnalyticsSite, AnalyticsWindow, DataQualityGap, ForecastRow, TelemetryRow } from './types';
import { Notice } from './tabs/ui';

interface Props { site: AnalyticsSite; range: Range; win: AnalyticsWindow; group: 'energy' | 'grid' }

interface SiteData {
  telemetry: TelemetryRow[]; forecast: ForecastRow[]; gaps: DataQualityGap[];
  uptime: { rollingAvgUptimePct: number | null } | null; forecastAccuracy: any;
  latest: any | null; smartDevices: any[]; ctReading: any | null;
}

export default function SiteSections({ site, range, win, group }: Props) {
  const [data, setData] = useState<SiteData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const siteId = site.site_id;
  const startIso = range.start.toISOString();
  const endIso = range.end.toISOString();

  const load = useCallback(async (spinner: boolean) => {
    if (spinner) { setData(null); setError(null); }
    try {
      const spanMs = range.end.getTime() - range.start.getTime();
      const uptimeDays = Math.max(1, Math.ceil(spanMs / 86_400_000));
      // ≤ 24 h: live 5-min telemetry; longer: 15-min history (SiteDataPanel's convention).
      const telemetryPromise = spanMs <= 24 * 3_600_000
        ? apiService.getSiteTelemetry(siteId, { start_date: startIso, end_date: endIso, aggregate: '5min' })
        : apiService.getSiteHistory(siteId, { start_date: startIso, end_date: endIso, aggregate: '15min' });
      const [telemetry, forecast, gaps, uptime, forecastAccuracy, overview] = await Promise.all([
        telemetryPromise.catch(() => []),
        apiService.getSiteForecast(siteId, { start_date: startIso, end_date: endIso }).catch(() => []),
        apiService.getSiteDataQualityGaps(siteId, startIso, endIso).catch(() => []),
        apiService.getSiteUptime(siteId, uptimeDays).catch(() => null),
        apiService.getForecastAccuracy(siteId, 30).catch(() => null),
        apiService.getStaffOverview(siteId).catch(() => null),
      ]);
      setData({
        telemetry: Array.isArray(telemetry) ? telemetry : [],
        forecast: Array.isArray(forecast) ? forecast : [],
        gaps: Array.isArray(gaps) ? gaps : [],
        uptime, forecastAccuracy,
        latest: overview?.realtime ?? null,
        smartDevices: Array.isArray(overview?.smart_devices) ? overview.smart_devices : [],
        ctReading: overview?.energy_meter_latest ?? null,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load site analytics');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteId, startIso, endIso]);

  useEffect(() => {
    load(true);
    const iv = setInterval(() => { if (!document.hidden) load(false); }, 60_000);
    return () => clearInterval(iv);
  }, [load]);

  if (error) return <Notice tone="bad">{error}</Notice>;
  if (!data) return <LoadingBlock height={260} />;

  if (group === 'grid') {
    const latestTs = data.latest?.latest_telemetry?.timestamp
      ?? (data.telemetry.length ? data.telemetry[data.telemetry.length - 1].timestamp : null);
    return (
      <>
        <GridReliabilitySection gaps={data.gaps} availabilityPct={data.uptime?.rollingAvgUptimePct ?? null} latestTelemetryTs={latestTs} />
        <PowerQualitySection telemetry={data.telemetry} />
      </>
    );
  }
  return (
    <>
      <EnergyFlowSnapshot siteId={siteId} telemetry={data.telemetry} win={win} smartDevices={data.smartDevices} ctReading={data.ctReading} />
      <PerformanceSection telemetry={data.telemetry} forecast={data.forecast} forecastAccuracy={data.forecastAccuracy} />
      <SolarResourceSection telemetry={data.telemetry} capacityKw={site.capacity_kw} />
      <UtilizationSection telemetry={data.telemetry} capacityKw={site.capacity_kw} />
    </>
  );
}
