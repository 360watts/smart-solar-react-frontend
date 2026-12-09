// Technical Analytics (admin). Scope bar (a site, or any one device incl. site-less) + window + tabs.
// Design: smart-solar-django-backend/docs/superpowers/specs/2026-12-09-technical-analytics-design.md
import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Activity, BarChart3, Cpu, FileText, type LucideIcon } from 'lucide-react';
import PageHeader from '../../../shared/layout/PageHeader';
import { apiService } from '../../../services/api';
import { useDebouncedValue } from '../../../shared/hooks/useDebounce';
import DailyReportTab from './tabs/DailyReportTab';
import DevicesTab, { type DeviceRow } from './tabs/DevicesTab';
import ElectricalTab from './tabs/ElectricalTab';
import { Notice, useTokens } from './tabs/ui';
import { WINDOWS, windowRange, type DeviceOption, type Scope } from './scope';
import type { AnalyticsSite, AnalyticsWindow } from './types';

type TabKey = 'report' | 'devices' | 'electrical';
const TABS: { key: TabKey; label: string; icon: LucideIcon }[] = [
  { key: 'report', label: 'Daily Report', icon: FileText },
  { key: 'devices', label: 'Devices', icon: Cpu },
  { key: 'electrical', label: 'Electrical', icon: Activity },
];

export default function Analytics() {
  const tokens = useTokens();
  const [params, setParams] = useSearchParams();
  const [sites, setSites] = useState<AnalyticsSite[] | null>(null);
  const [devices, setDevices] = useState<DeviceOption[]>([]);
  const [win, setWin] = useState<AnalyticsWindow>('24h');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const debStart = useDebouncedValue(customStart, { delay: 500 });
  const debEnd = useDebouncedValue(customEnd, { delay: 500 });

  useEffect(() => {
    apiService.getAllSites()
      .then((list: any[]) => setSites((list ?? []).map(s => ({
        site_id: s.site_id, display_name: s.display_name, capacity_kw: s.capacity_kw ?? null,
        inverter_capacity_kw: s.inverter_capacity_kw ?? null, devices: Array.isArray(s.devices) ? s.devices : [],
      }))))
      .catch(() => setSites([]));
    // The devices endpoint caps a page at 100; walk the pages (a fleet is a few hundred).
    (async () => {
      const out: DeviceOption[] = [];
      for (let p = 1; p <= 20; p++) {
        const res = await apiService.getDevices(undefined, p, 100);
        for (const d of res.results ?? []) out.push({ id: d.id, serial: d.device_serial, siteId: d.site_id || null, type: d.device_type ?? 'gateway' });
        if (!res.has_next) break;
      }
      setDevices(out);
    })().catch(() => undefined);
  }, []);

  const tab = (params.get('tab') as TabKey) || 'devices';
  const deviceParam = params.get('device');
  const siteParam = params.get('site');
  const scope: Scope | null = useMemo(() => {
    if (deviceParam && /^\d+$/.test(deviceParam)) {
      const id = Number(deviceParam);
      return { kind: 'device', deviceId: id, siteId: devices.find(d => d.id === id)?.siteId ?? null };
    }
    const siteId = siteParam || sites?.[0]?.site_id;
    return siteId ? { kind: 'site', siteId } : null;
  }, [deviceParam, siteParam, sites, devices]);

  const set = (next: Record<string, string | null>) => {
    const p = new URLSearchParams(params);
    Object.entries(next).forEach(([k, v]) => (v == null ? p.delete(k) : p.set(k, v)));
    setParams(p, { replace: false });
  };
  const openDevice = (row: DeviceRow) => {
    if (row.kind !== 'plug') set({ device: String(row.id), tab: 'devices' });
  };

  // "now" is read once per window choice, so tabs do not refetch on every render (switch windows to refresh).
  const stableRange = useMemo(() => windowRange(win, debStart, debEnd), [win, debStart, debEnd]);
  const siteForTabs = scope?.siteId ? sites?.find(s => s.site_id === scope.siteId) ?? null : null;
  const activeTab = TABS.find(t => t.key === tab) ?? TABS[1];

  const selectStyle: React.CSSProperties = {
    background: tokens.surface, border: `1px solid ${tokens.border}`, borderRadius: 10, padding: '8px 12px',
    color: tokens.text, fontWeight: 700, fontSize: '0.86rem', maxWidth: 320,
  };
  const segBtn = (active: boolean): React.CSSProperties => ({
    border: 'none', borderRadius: 6, cursor: 'pointer', padding: '6px 12px', fontSize: '0.78rem', fontWeight: 600,
    background: active ? tokens.surface : 'transparent', color: active ? tokens.text : tokens.textMuted,
  });
  const bySite = useMemo(() => {
    const groups = new Map<string, DeviceOption[]>();
    for (const d of devices) {
      const k = d.siteId ?? '';
      groups.set(k, [...(groups.get(k) ?? []), d]);
    }
    return Array.from(groups.entries()).sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b)));
  }, [devices]);

  return (
    <div>
      <PageHeader icon={<BarChart3 size={22} />} title="Technical Analytics"
                  subtitle="Data health, device vitals, electrical cross-checks and the daily report, for a site's devices or a single device" />

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
        <div style={{ display: 'flex', gap: 2, padding: 2, borderRadius: 8, background: tokens.surfaceMuted }}>
          <button style={segBtn(scope?.kind !== 'device')} onClick={() => set({ device: null, site: scope?.siteId ?? sites?.[0]?.site_id ?? null })}>Site</button>
          <button style={segBtn(scope?.kind === 'device')} onClick={() => devices[0] && set({ device: String(devices.find(d => d.siteId === scope?.siteId)?.id ?? devices[0].id) })}>Device</button>
        </div>
        {scope?.kind !== 'device' ? (
          <select aria-label="Site" style={selectStyle} value={scope?.siteId ?? ''} onChange={e => set({ site: e.target.value, device: null })}>
            {(sites ?? []).map(s => <option key={s.site_id} value={s.site_id}>{s.display_name} · {s.site_id}</option>)}
          </select>
        ) : (
          <select aria-label="Device" style={selectStyle} value={String(scope.deviceId)} onChange={e => set({ device: e.target.value })}>
            {bySite.map(([site, list]) => (
              <optgroup key={site || 'none'} label={site || 'No site (standalone)'}>
                {list.map(d => <option key={d.id} value={d.id}>{d.serial} · {d.type === 'energy_meter' ? 'meter' : d.type} · #{d.id}</option>)}
              </optgroup>
            ))}
          </select>
        )}
        <div style={{ display: 'flex', gap: 2, padding: 2, borderRadius: 8, background: tokens.surfaceMuted, marginLeft: 'auto' }}>
          {WINDOWS.map(w => <button key={w.key} style={segBtn(win === w.key)} onClick={() => setWin(w.key)}>{w.label}</button>)}
          <button style={segBtn(win === 'custom')} onClick={() => setWin('custom')}>Custom</button>
        </div>
        {win === 'custom' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <input type="date" aria-label="From" value={customStart} onChange={e => setCustomStart(e.target.value)} style={{ ...selectStyle, padding: '6px 10px' }} />
            <span style={{ color: tokens.textMuted, fontSize: '0.78rem' }}>to</span>
            <input type="date" aria-label="To" value={customEnd} onChange={e => setCustomEnd(e.target.value)} style={{ ...selectStyle, padding: '6px 10px' }} />
          </div>
        )}
      </div>

      <div role="tablist" style={{ display: 'flex', gap: 4, marginBottom: 18, borderBottom: `1px solid ${tokens.border}`, overflowX: 'auto' }}>
        {TABS.map(t => {
          const Icon = t.icon;
          const active = activeTab.key === t.key;
          return (
            <button key={t.key} role="tab" aria-selected={active}
                    onClick={() => set({ tab: t.key })}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap', border: 'none', background: 'transparent',
                      cursor: 'pointer', padding: '10px 14px', fontSize: '0.82rem', fontWeight: 700,
                      color: active ? tokens.primary : tokens.textMuted,
                      borderBottom: active ? `2px solid ${tokens.primary}` : '2px solid transparent', marginBottom: -1,
                    }}>
              <Icon size={14} />{t.label}
            </button>
          );
        })}
      </div>

      {sites == null ? null : !scope ? (
        <Notice>No sites or devices found.</Notice>
      ) : !stableRange ? (
        <Notice>Pick a start and end date (end after start, at most 31 days).</Notice>
      ) : activeTab.key === 'report' ? (
        <DailyReportTab siteId={scope.siteId} onOpenDevice={openDevice} />
      ) : activeTab.key === 'devices' ? (
        <DevicesTab scope={scope} range={stableRange} win={win} site={siteForTabs} onOpenDevice={openDevice} />
      ) : (
        <ElectricalTab scope={scope} range={stableRange} win={win} site={siteForTabs} />
      )}
    </div>
  );
}
