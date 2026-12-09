// The gateway's inverter energy analysis (Devices tab drill-down).
import React, { useCallback, useEffect, useState } from 'react';
import { apiService } from '../../../services/api';
import EnergyFlowSnapshot from './sections/EnergyFlowSnapshot';
import PerformanceSection from './sections/PerformanceSection';
import SolarResourceSection from './sections/SolarResourceSection';
import UtilizationSection from './sections/UtilizationSection';
import { LoadingBlock } from './sections/shared';
import type { Range } from './scope';
import type { AnalyticsSite, AnalyticsWindow, ForecastRow, TelemetryRow } from './types';
import { Notice } from './tabs/ui';

interface Props { site: AnalyticsSite; range: Range; win: AnalyticsWindow }

interface SiteData {
  telemetry: TelemetryRow[]; forecast: ForecastRow[]; forecastAccuracy: any;
  latest: any | null; smartDevices: any[]; ctReading: any | null;
}

export default function SiteSections({ site, range, win }: Props) {
  const [data, setData] = useState<SiteData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const siteId = site.site_id;
  const startIso = range.start.toISOString();
  const endIso = range.end.toISOString();

  const load = useCallback(async (spinner: boolean) => {
    if (spinner) { setData(null); setError(null); }
    try {
      const spanMs = range.end.getTime() - range.start.getTime();
      // ≤ 24 h: live 5-min telemetry; longer: 15-min history (SiteDataPanel's convention).
      const telemetryPromise = spanMs <= 24 * 3_600_000
        ? apiService.getSiteTelemetry(siteId, { start_date: startIso, end_date: endIso, aggregate: '5min' })
        : apiService.getSiteHistory(siteId, { start_date: startIso, end_date: endIso, aggregate: '15min' });
      const [telemetry, forecast, forecastAccuracy, overview] = await Promise.all([
        telemetryPromise.catch(() => []),
        apiService.getSiteForecast(siteId, { start_date: startIso, end_date: endIso }).catch(() => []),
        apiService.getForecastAccuracy(siteId, 30).catch(() => null),
        apiService.getStaffOverview(siteId).catch(() => null),
      ]);
      setData({
        telemetry: Array.isArray(telemetry) ? telemetry : [],
        forecast: Array.isArray(forecast) ? forecast : [],
        forecastAccuracy,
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

  return (
    <>
      <EnergyFlowSnapshot siteId={siteId} telemetry={data.telemetry} win={win} smartDevices={data.smartDevices} ctReading={data.ctReading} />
      <PerformanceSection telemetry={data.telemetry} forecast={data.forecast} forecastAccuracy={data.forecastAccuracy} />
      <SolarResourceSection telemetry={data.telemetry} capacityKw={site.capacity_kw} />
      <UtilizationSection telemetry={data.telemetry} capacityKw={site.capacity_kw} />
    </>
  );
}
