import React from 'react';
import {
  Chart as ChartJS,
  CategoryScale, LinearScale, PointElement, LineElement, BarElement,
  Tooltip as CJTooltip, Legend as CJLegend, Filler,
} from 'chart.js';
import ZoomPlugin from 'chartjs-plugin-zoom';
import { useTheme } from '../../../../contexts/ThemeContext';
import { getDesignTokens } from '../../../../shared/theme';
import { useChartZoomState, ZoomResetButton } from '../../../../shared/components/SiteDataPanel/chartUtils';

ChartJS.register(
  CategoryScale, LinearScale, PointElement, LineElement, BarElement,
  CJTooltip, CJLegend, Filler, ZoomPlugin,
);

export { useChartZoomState, ZoomResetButton };

// ─── Section shell ────────────────────────────────────────────────────────────

export function SectionCard({
  title, subtitle, action, children,
}: { title: string; subtitle?: string; action?: React.ReactNode; children: React.ReactNode }) {
  const { isDark } = useTheme();
  const tokens = getDesignTokens(isDark);
  return (
    <div style={{
      background: tokens.surface, border: `1px solid ${tokens.border}`,
      borderRadius: 16, padding: '18px 20px', marginBottom: 20,
    }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 14, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: '1rem', fontWeight: 800, color: tokens.text, letterSpacing: '-0.01em' }}>{title}</div>
          {subtitle && <div style={{ fontSize: '0.78rem', color: tokens.textMuted, marginTop: 3 }}>{subtitle}</div>}
        </div>
        {action && <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>{action}</div>}
      </div>
      {children}
    </div>
  );
}

export function StatTile({ label, value, sub, accent }: { label: string; value: string; sub?: string; accent?: string }) {
  const { isDark } = useTheme();
  const tokens = getDesignTokens(isDark);
  return (
    <div style={{
      background: tokens.surfaceMuted, border: `1px solid ${tokens.border}`,
      borderRadius: 12, padding: '12px 14px', minWidth: 120, flex: 1,
    }}>
      <div style={{ fontSize: '0.75rem', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: tokens.textDim }}>{label}</div>
      <div style={{ fontSize: '1.35rem', fontWeight: 800, color: accent ?? tokens.text, marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
      {sub && <div style={{ fontSize: '0.75rem', color: tokens.textMuted, marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

export function StatRow({ children }: { children: React.ReactNode }) {
  return <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>{children}</div>;
}

export function LoadingBlock({ height = 180 }: { height?: number }) {
  const { isDark } = useTheme();
  return <div style={{ height, borderRadius: 10, background: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.03)' }} />;
}
