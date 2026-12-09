// Scope + window for the Analytics page. Backend: smart-solar-django-backend
// docs/superpowers/specs/2026-12-09-technical-analytics-design.md
import type { AnalyticsWindow } from './types';

export type Scope =
  | { kind: 'site'; siteId: string }
  | { kind: 'device'; deviceId: number; siteId: string | null }
  | { kind: 'plug'; plugId: number; siteId: string | null };

export interface DeviceOption { id: number; kind: 'gateway' | 'meter' | 'plug'; name: string; serial: string; siteId: string | null }

export const WINDOWS: { key: Exclude<AnalyticsWindow, 'custom'>; label: string; days: number }[] = [
  { key: '24h', label: '24h', days: 1 },
  { key: '7d', label: '7 days', days: 7 },
  { key: '30d', label: '30 days', days: 30 },
];

export interface Range { start: Date; end: Date }

/** null while a custom range is incomplete or invalid. Custom ranges are capped at 31 days (backend limit). */
export function windowRange(win: AnalyticsWindow, customStart: string, customEnd: string, now = new Date()): Range | null {
  if (win === 'custom') {
    if (!customStart || !customEnd) return null;
    const start = new Date(`${customStart}T00:00:00`);
    const end = new Date(`${customEnd}T23:59:59`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) return null;
    if (end.getTime() - start.getTime() > 31 * 86_400_000) return null;
    return { start, end };
  }
  const days = WINDOWS.find(w => w.key === win)?.days ?? 1;
  return { start: new Date(now.getTime() - days * 86_400_000), end: now };
}

export const fmtPct = (v: number | null | undefined) => (v == null ? '—' : `${v.toFixed(1)}%`);
export const fmtNum = (v: number | null | undefined, digits = 0) => (v == null ? '—' : v.toFixed(digits));
/** For a device silent the whole window: a window of the same length that ends at its last reading. */
export function silentRange(range: Range, lastReadingAt: string | null): Range | null {
  if (!lastReadingAt) return null;
  const end = new Date(lastReadingAt);
  return { start: new Date(end.getTime() - (range.end.getTime() - range.start.getTime())), end };
}
export function fmtMinutes(min: number | null | undefined): string {
  if (min == null) return '—';
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return h < 48 ? `${h} h ${min % 60} min` : `${Math.round(h / 24)} d`;
}
export function fmtAgo(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return 'never';
  const s = Math.max(0, (now - new Date(iso).getTime()) / 1000);
  if (s < 90) return `${Math.round(s)} s ago`;
  if (s < 5400) return `${Math.round(s / 60)} min ago`;
  if (s < 172800) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
}
/** Coverage colour band used by the table and heatmap. */
export function coverageTone(pct: number | null | undefined): 'good' | 'warn' | 'bad' | 'none' {
  if (pct == null) return 'none';
  if (pct >= 95) return 'good';
  if (pct >= 75) return 'warn';
  return 'bad';
}
