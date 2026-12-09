import React from 'react';
import { useTheme } from '../../../../contexts/ThemeContext';
import { getDesignTokens } from '../../../../shared/theme';
import { coverageTone } from '../scope';

export function useTokens() {
  const { isDark } = useTheme();
  return getDesignTokens(isDark);
}

export function toneColors(tokens: ReturnType<typeof getDesignTokens>, tone: string) {
  if (tone === 'good') return { fg: tokens.success, bg: tokens.successSoft };
  if (tone === 'warn' || tone === 'warning') return { fg: tokens.warning, bg: tokens.warningSoft };
  if (tone === 'bad' || tone === 'critical') return { fg: tokens.danger, bg: tokens.dangerSoft };
  return { fg: tokens.textMuted, bg: tokens.surfaceMuted };
}

export function Pill({ tone, children, title }: { tone: string; children: React.ReactNode; title?: string }) {
  const tokens = useTokens();
  const c = toneColors(tokens, tone);
  return (
    <span title={title} style={{
      display: 'inline-block', padding: '2px 9px', borderRadius: 999, fontSize: '0.75rem', fontWeight: 700,
      color: c.fg, background: c.bg, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums',
    }}>{children}</span>
  );
}

// Long tables scroll inside the card (header stays visible) instead of stretching the page.
export function Table({ head, children, maxHeight = 420 }: { head: React.ReactNode[]; children: React.ReactNode; maxHeight?: number }) {
  const tokens = useTokens();
  return (
    <div style={{ overflow: 'auto', maxHeight }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={i} style={{
                textAlign: i === 0 ? 'left' : 'right', padding: '9px 12px', fontSize: '0.75rem', fontWeight: 700,
                letterSpacing: '0.04em', textTransform: 'uppercase', color: tokens.textDim, whiteSpace: 'nowrap',
                borderBottom: `1px solid ${tokens.border}`, position: 'sticky', top: 0, zIndex: 1, background: 'var(--card)',
              }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function Td({ children, left, title, color }: { children: React.ReactNode; left?: boolean; title?: string; color?: string }) {
  const tokens = useTokens();
  return (
    <td title={title} style={{
      padding: '9px 12px', textAlign: left ? 'left' : 'right', color: color ?? tokens.text,
      borderTop: `1px solid ${tokens.border}`, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap',
    }}>{children}</td>
  );
}

export function Notice({ tone = 'info', children }: { tone?: string; children: React.ReactNode }) {
  const tokens = useTokens();
  const c = toneColors(tokens, tone);
  return (
    <div style={{ padding: '10px 14px', borderRadius: 12, background: c.bg, color: c.fg, fontSize: '0.84rem', marginBottom: 14 }}>
      {children}
    </div>
  );
}

/** Day × hour coverage grid: one row per IST day, 24 cells of 0–100 %. */
export function Heatmap({ days }: { days: { day: string; hours: number[] }[] }) {
  const tokens = useTokens();
  if (!days?.length) return null;
  const cell = days.length > 14 ? 12 : 16;
  return (
    <div style={{ overflow: 'auto', maxHeight: 380 }}>
      <div style={{ display: 'grid', gridTemplateColumns: `72px repeat(24, ${cell}px)`, gap: 2, alignItems: 'center' }}>
        <div />
        {Array.from({ length: 24 }, (_, h) => (
          <div key={h} style={{ fontSize: '0.75rem', color: tokens.textDim, textAlign: 'center' }}>{h % 6 === 0 ? h : ''}</div>
        ))}
        {days.map(d => (
          <React.Fragment key={d.day}>
            <div style={{ fontSize: '0.75rem', color: tokens.textMuted, fontFamily: 'Fira Code, monospace' }}>{d.day.slice(5)}</div>
            {d.hours.map((pct, h) => {
              const c = toneColors(tokens, pct === 0 ? 'bad' : coverageTone(pct));
              return (
                <div key={h} title={`${d.day} ${String(h).padStart(2, '0')}:00 — ${pct}%`}
                     style={{ width: cell, height: cell, borderRadius: 3, background: pct === 0 ? c.bg : c.fg, opacity: pct === 0 ? 1 : 0.35 + pct / 160 }} />
              );
            })}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}
