import React, { useEffect, useState } from 'react';
import { apiService } from '../../../services/api';
import { attentionItems, type ElectricalLike, type Item } from './attention';
import { cached } from './fetchCache';
import { fmtAgo, type Range } from './scope';
import type { DeviceRow } from './tabs/DevicesTab';
import { Pill, toneColors, useTokens } from './tabs/ui';

/** Live summary above the tabs for a site and window (replaces the stored daily report, Dec 9). */
export default function AttentionStrip({ siteId, range, onOpenDevice }: { siteId: string; range: Range; onOpenDevice: (row: DeviceRow) => void }) {
  const tokens = useTokens();
  const [items, setItems] = useState<Item[] | null>(null);
  const s = range.start.toISOString();
  const e = range.end.toISOString();

  useEffect(() => {
    let cancelled = false;
    setItems(null);
    Promise.all([
      cached(`devices:${siteId}:${s}:${e}`, () => apiService.getAnalyticsDevices({ siteId }, s, e)).catch(() => null),
      cached(`elec:site:${siteId}:${s}:${e}`, () => apiService.getAnalyticsElectrical({ siteId }, s, e)).catch(() => null),
    ]).then(([d, el]) => {
      if (!cancelled) setItems(attentionItems(d?.devices ?? null, el as ElectricalLike | null, iso => fmtAgo(iso)));
    });
    return () => { cancelled = true; };
  }, [siteId, s, e]);

  if (items == null) return null;
  const c = toneColors(tokens, items.some(i => i.tone === 'bad') ? 'bad' : items.some(i => i.tone === 'warning') ? 'warning' : 'good');
  return (
    <div style={{ border: `1px solid ${tokens.border}`, borderLeft: `4px solid ${c.fg}`, borderRadius: 12, padding: '10px 14px', marginBottom: 16 }}>
      <div style={{ fontWeight: 700, fontSize: '0.86rem', marginBottom: items.length ? 6 : 0 }}>
        {items.length ? `Needs attention (${items.length})` : 'Nothing needs attention in this window'}
      </div>
      <div style={{ maxHeight: 180, overflowY: 'auto' }}>
        {items.map((it, i) => (
          <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '3px 0', fontSize: '0.86rem' }}>
            <Pill tone={it.tone}>{it.tone === 'bad' ? 'problem' : it.tone === 'warning' ? 'check' : 'note'}</Pill>
            {it.row
              ? <button onClick={() => onOpenDevice(it.row!)} style={{ border: 'none', background: 'none', padding: 0, cursor: 'pointer', color: tokens.text, textAlign: 'left', textDecoration: 'underline dotted' }}>{it.text}</button>
              : <span>{it.text}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}
