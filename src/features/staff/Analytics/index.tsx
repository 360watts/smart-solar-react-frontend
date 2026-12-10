// Technical Analytics (all staff; viewers see only their own sites/devices, filtered by the backend). Scope bar (a site, or any one device incl. site-less) + window + tabs.
// Design: smart-solar-django-backend/docs/superpowers/specs/2026-12-09-technical-analytics-design.md
import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Activity, BarChart3, Cpu, Sun, type LucideIcon } from 'lucide-react';
import PageHeader from '../../../shared/layout/PageHeader';
import { apiService } from '../../../services/api';
import { useDebouncedValue } from '../../../shared/hooks/useDebounce';
import AttentionStrip from './AttentionStrip';
import DevicesTab, { type DeviceRow } from './tabs/DevicesTab';
import ElectricalTab from './tabs/ElectricalTab';
import EnergyTab from './tabs/EnergyTab';
import { Notice, useTokens } from './tabs/ui';
import { WINDOWS, windowRange, type DeviceOption, type Scope } from './scope';
import type { AnalyticsSite, AnalyticsWindow } from './types';

type TabKey = 'devices' | 'electrical' | 'energy';
const TABS: { key: TabKey; label: string; icon: LucideIcon }[] = [
  { key: 'devices', label: 'Devices', icon: Cpu },
  { key: 'electrical', label: 'Electrical', icon: Activity },
  { key: 'energy', label: 'Energy & inverter', icon: Sun },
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
    const picker = apiService.getAnalyticsPicker();
    picker.then(r => setDevices(r.sites.flatMap(s => s.devices.map(d => ({ ...d, siteId: s.site_id })))))
      .catch(() => undefined);
    apiService.getAllSites()
      .then((list: any[]) => setSites((list ?? []).map(s => ({
        site_id: s.site_id, display_name: s.display_name, capacity_kw: s.capacity_kw ?? null,
        inverter_capacity_kw: s.inverter_capacity_kw ?? null, devices: Array.isArray(s.devices) ? s.devices : [],
      }))))
      // Viewers cannot list sites: use the sites they hold whole, from the (already filtered) picker.
      .catch(() => picker
        .then(r => setSites(r.sites.filter(s => s.whole_site && s.site_id).map(s => ({
          site_id: s.site_id as string, display_name: s.display_name || (s.site_id as string), capacity_kw: s.capacity_kw ?? null,
          inverter_capacity_kw: s.inverter_capacity_kw ?? null, devices: [],
        }))))
        .catch(() => setSites([])));
  }, []);

  const tab = (params.get('tab') as TabKey) || 'devices';
  const deviceParam = params.get('device');
  const plugParam = params.get('plug');
  const siteParam = params.get('site');
  const scope: Scope | null = useMemo(() => {
    if (plugParam && /^\d+$/.test(plugParam)) {
      const id = Number(plugParam);
      return { kind: 'plug', plugId: id, siteId: devices.find(d => d.kind === 'plug' && d.id === id)?.siteId ?? null };
    }
    if (deviceParam && /^\d+$/.test(deviceParam)) {
      const id = Number(deviceParam);
      return { kind: 'device', deviceId: id, siteId: devices.find(d => d.kind !== 'plug' && d.id === id)?.siteId ?? null };
    }
    const siteId = siteParam || sites?.[0]?.site_id;
    if (siteId) return { kind: 'site', siteId };
    const gear = devices.find(d => d.kind !== 'plug');  // a viewer given single devices only
    return gear ? { kind: 'device', deviceId: gear.id, siteId: gear.siteId } : null;
  }, [plugParam, deviceParam, siteParam, sites, devices]);

  const set = (next: Record<string, string | null>) => {
    const p = new URLSearchParams(params);
    Object.entries(next).forEach(([k, v]) => (v == null ? p.delete(k) : p.set(k, v)));
    setParams(p, { replace: false });
  };
  const pickDevice = (kind: string, id: number) => set(kind === 'plug' ? { plug: String(id), device: null } : { device: String(id), plug: null });
  const openDevice = (row: DeviceRow) => {
    set(row.kind === 'plug' ? { plug: String(row.id), device: null, tab: 'devices' } : { device: String(row.id), plug: null, tab: 'devices' });
  };

  // "now" is read once per window choice, so tabs do not refetch on every render (switch windows to refresh).
  const stableRange = useMemo(() => windowRange(win, debStart, debEnd), [win, debStart, debEnd]);
  const siteForTabs = scope?.siteId ? sites?.find(s => s.site_id === scope.siteId) ?? null : null;
  const activeTab = TABS.find(t => t.key === tab) ?? TABS[0];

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
    // Plugs are not in the dropdown (they are listed in the site's Devices table and open from there); the one
    // currently open stays so the select does not go blank.
    const openPlug = scope?.kind === 'plug' ? scope.plugId : null;
    for (const d of devices) {
      if (d.kind === 'plug' && d.id !== openPlug) continue;
      const k = d.siteId ?? '';
      groups.set(k, [...(groups.get(k) ?? []), d]);
    }
    return Array.from(groups.entries()).sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b)));
  }, [devices, scope]);

  return (
    <div>
      <PageHeader icon={<BarChart3 size={22} />} title="Technical Analytics"
                  subtitle="Live health of a site's devices, its grid and its energy, for the window you pick" />

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
        <div style={{ display: 'flex', gap: 2, padding: 2, borderRadius: 8, background: tokens.surfaceMuted }}>
          <button style={segBtn(scope?.kind === 'site')} disabled={!sites?.length} onClick={() => set({ device: null, plug: null, site: scope?.siteId ?? sites?.[0]?.site_id ?? null })}>Site</button>
          <button style={segBtn(scope?.kind !== 'site')} onClick={() => { const gear = devices.filter(x => x.kind !== 'plug'); const d = gear.find(x => x.siteId === scope?.siteId) ?? gear[0]; if (d) pickDevice(d.kind, d.id); }}>Device</button>
        </div>
        {!scope || scope.kind === 'site' ? (
          <select aria-label="Site" style={selectStyle} value={scope?.siteId ?? ''} onChange={e => set({ site: e.target.value, device: null, plug: null })}>
            {(sites ?? []).map(s => <option key={s.site_id} value={s.site_id}>{s.display_name} · {s.site_id}</option>)}
          </select>
        ) : (
          <select aria-label="Device" style={selectStyle} value={scope.kind === 'plug' ? `plug:${scope.plugId}` : `${devices.find(d => d.kind !== 'plug' && d.id === scope.deviceId)?.kind ?? 'gateway'}:${scope.deviceId}`}
                  onChange={e => { const [k, id] = e.target.value.split(':'); pickDevice(k, Number(id)); }}>
            {bySite.map(([site, list]) => (
              <optgroup key={site || 'none'} label={site || 'No site (standalone)'}>
                {list.map(d => <option key={`${d.kind}:${d.id}`} value={`${d.kind}:${d.id}`}>{d.name} · {d.kind} · {d.serial}</option>)}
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

      {scope?.kind === 'site' && scope.siteId && stableRange && (
        <AttentionStrip siteId={scope.siteId} range={stableRange} onOpenDevice={openDevice} />
      )}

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
      ) : activeTab.key === 'devices' ? (
        <DevicesTab scope={scope} range={stableRange} win={win} site={siteForTabs} onOpenDevice={openDevice} />
      ) : scope.kind === 'plug' ? (
        <Notice>Plugs have no {activeTab.key === 'energy' ? 'inverter energy' : 'electrical checks'}; see the Devices tab.</Notice>
      ) : activeTab.key === 'energy' ? (
        <EnergyTab scope={scope} range={stableRange} />
      ) : (
        <ElectricalTab scope={scope} range={stableRange} />
      )}
    </div>
  );
}
