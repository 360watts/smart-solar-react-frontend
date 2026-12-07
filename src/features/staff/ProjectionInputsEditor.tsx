import React, { useEffect, useState } from 'react';
import { Check, X, Edit3, AlertCircle, Plus, Trash2 } from 'lucide-react';
import { apiService, BillingConfig, BreakEvenProjection, PreSolarBill } from '../../services/api';

// Break-even projection inputs (backend plan 2026-12-07 phase 2; scenarios
// smart-solar-django-backend/docs/test-scenarios/seasonal-break-even.md).

type BillRow = { period: string; units: string };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Dec 2025" (as stored) -> "2025-12" (what <input type="month"> holds); anything else passes through. */
export const toMonthInput = (period: string): string => {
  const m = /^([A-Za-z]{3})[a-z]*\s+(\d{4})$/.exec(period.trim());
  const i = m ? MONTHS.findIndex(x => x.toLowerCase() === m[1].toLowerCase()) : -1;
  return i >= 0 ? `${m![2]}-${String(i + 1).padStart(2, '0')}` : period;
};

/** A bill read in month M covers about mid M-2 to mid M (the backend spreads it that way). */
export const coverText = (value: string): string | null => {
  const m = /^(\d{4})-(\d{2})$/.exec(value);
  if (!m) return null;
  const read = Number(m[2]) - 1;
  return `covers mid-${MONTHS[(read + 10) % 12]} – mid-${MONTHS[read]}`;
};

/** Rows with only one of month and units filled: saving would silently drop them. */
export const incompleteRows = (rows: BillRow[]): number =>
  rows.filter(r => !r.period.trim() !== !r.units.trim()).length;

/** The amber prompt: the customer sees only a rough year range and staff haven't given the inputs that fix it. */
export const needsInputsPrompt = (projection: BreakEvenProjection | null | undefined, cfg: BillingConfig): boolean =>
  projection?.confidence === 'low' && !cfg.quotation && cfg.pre_solar_bills.length < 6;

/** Rows with a month and units; blank rows are dropped. */
export const billsPayload = (rows: BillRow[]): PreSolarBill[] =>
  rows.filter(r => r.period.trim() && r.units.trim()).map(r => ({ period: r.period.trim(), units: parseFloat(r.units) }));

const monthYear = (iso: string | null) =>
  iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }) : null;

/** "Aug 2033 (Mar 2032 – Jun 2037), low confidence". */
export const projectionText = (p: BreakEvenProjection | null | undefined): string | null => {
  if (!p) return null;
  const point = monthYear(p.breakEvenDate) ?? 'beyond 25 years';
  const early = monthYear(p.earlyBreakEvenDate);
  const late = monthYear(p.lateBreakEvenDate) ?? 'beyond 25 years';
  return `${point}${early ? ` (${early} – ${late})` : ''}, ${p.confidence} confidence`;
};

const label: React.CSSProperties = {
  fontSize: '0.75rem', fontWeight: 700, letterSpacing: '0.1em', color: 'rgba(255,255,255,0.3)',
  textTransform: 'uppercase', marginBottom: 6,
};
const hint: React.CSSProperties = { fontSize: '0.75rem', color: 'rgba(255,255,255,0.35)', marginTop: 4 };
const muted: React.CSSProperties = { fontSize: '0.82rem', color: 'rgba(255,255,255,0.55)', lineHeight: 1.6 };
const input: React.CSSProperties = {
  fontFamily: '"Fira Code", monospace', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(233,185,73,0.35)',
  borderRadius: 2, color: '#E9B949', fontSize: '0.9rem', padding: '6px 10px', width: '100%', boxSizing: 'border-box',
};
const btn: React.CSSProperties = {
  fontFamily: '"Fira Code", monospace', display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px',
  background: 'transparent', color: 'rgba(255,255,255,0.55)', border: '1px solid rgba(255,255,255,0.12)',
  borderRadius: 2, fontSize: '0.78rem', cursor: 'pointer',
};

interface Props { siteId: string; onSaved: () => void; projection?: BreakEvenProjection | null }

export default function ProjectionInputsEditor({ siteId, onSaved, projection }: Props) {
  const [cfg, setCfg] = useState<BillingConfig | null>(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [quotation, setQuotation] = useState('');
  const [rows, setRows] = useState<BillRow[]>([]);
  const [runningCost, setRunningCost] = useState('');
  const [subsidy, setSubsidy] = useState('');
  const [subsidyOn, setSubsidyOn] = useState('');

  const sync = (c: BillingConfig) => {
    setCfg(c);
    setQuotation(c.quotation?.quote_number ?? '');
    setRows(c.pre_solar_bills.map(b => ({ period: toMonthInput(b.period), units: String(b.units) })));
    setRunningCost(c.running_cost_per_year ? String(c.running_cost_per_year) : '');
    setSubsidy(c.subsidy_pending_amount != null ? String(c.subsidy_pending_amount) : '');
    setSubsidyOn(c.subsidy_expected_on ?? '');
  };

  useEffect(() => {
    apiService.getBillingConfig(siteId).then(sync).catch(e => setErr(e?.message || 'Could not load the inputs'));
  }, [siteId]);

  const save = async () => {
    if (incompleteRows(rows)) {
      setErr('Each bill needs both a month and its units (or remove the row).');
      return;
    }
    setSaving(true);
    setErr(null);
    try {
      const res = await apiService.updateBillingConfig(siteId, {
        quotation: quotation || null,
        pre_solar_bills: billsPayload(rows),
        running_cost_per_year: runningCost === '' ? null : parseFloat(runningCost),
        subsidy_pending_amount: subsidy === '' ? null : parseFloat(subsidy),
        subsidy_expected_on: subsidyOn || null,
      });
      sync(res.config);
      setEditing(false);
      onSaved();
    } catch (e: any) {
      setErr(e?.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  if (!cfg) return err ? <div style={{ ...muted, color: '#E55A5A' }}>{err}</div> : null;

  const options = [...cfg.quotation_candidates];
  if (cfg.quotation && !options.some(o => o.quote_number === cfg.quotation!.quote_number)) options.unshift(cfg.quotation);

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
        <div style={label}>Break-even projection inputs</div>
        {!editing && <button style={btn} onClick={() => setEditing(true)}><Edit3 size={12} /> Edit</button>}
      </div>
      {needsInputsPrompt(projection, cfg) && (
        <div role="status" style={{ ...hint, color: '#E9B949', marginTop: 0, marginBottom: 10 }}>
          The customer sees only a rough year range: link the quotation, or add the 6 bills from the year before solar.
        </div>
      )}

      {!editing ? (
        <div style={muted}>
          <div>Quotation: {cfg.quotation ? `${cfg.quotation.quote_number} · ${cfg.quotation.readings} bills before solar · ₹${cfg.quotation.net_investment.toLocaleString('en-IN')}` : 'none linked'}</div>
          <div>Bills before solar entered here: {cfg.pre_solar_bills.length ? cfg.pre_solar_bills.map(b => `${b.period} ${b.units}`).join(', ') : 'none'}</div>
          <div>Running cost: ₹{cfg.running_cost_per_year.toLocaleString('en-IN')} a year</div>
          <div>Subsidy still to come: {cfg.subsidy_pending_amount != null
            ? `₹${cfg.subsidy_pending_amount.toLocaleString('en-IN')}${cfg.subsidy_expected_on ? ` by ${cfg.subsidy_expected_on}`
              : cfg.subsidy_assumed_on ? ` by ${cfg.subsidy_assumed_on} (assumed: installation + 90 days)` : ''}`
            : 'none'}</div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <div style={label}>Quotation the site was sold on</div>
            <select style={input} value={quotation} onChange={e => setQuotation(e.target.value)}>
              <option value="">None</option>
              {options.map(o => (
                <option key={o.quote_number} value={o.quote_number}>
                  {o.quote_number} · {o.status} · {o.system_kw} kW · ₹{o.net_investment.toLocaleString('en-IN')}
                </option>
              ))}
            </select>
            <div style={hint}>Its bills before solar and planned EV give the projection a full year from installation day.</div>
          </div>
          <div>
            <div style={label}>Bills before solar (if there is no quotation)</div>
            {rows.map((r, i) => (
              <div key={i} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 8, marginBottom: 6 }}>
                <div>
                  <input style={input} type="month" aria-label="Bill month" value={r.period}
                    onChange={e => setRows(rs => rs.map((x, j) => j === i ? { ...x, period: e.target.value } : x))} />
                  {coverText(r.period) && <div style={hint}>{coverText(r.period)}</div>}
                </div>
                <input style={input} type="number" min="0" placeholder="Units (kWh)" value={r.units}
                  onChange={e => setRows(rs => rs.map((x, j) => j === i ? { ...x, units: e.target.value } : x))} />
                <button style={btn} aria-label="Remove bill" onClick={() => setRows(rs => rs.filter((_, j) => j !== i))}>
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
            {rows.length < 6 && (
              <button style={btn} onClick={() => setRows(rs => [...rs, { period: '', units: '' }])}><Plus size={12} /> Add bill</button>
            )}
            <div style={hint}>Up to 6 bimonthly bills from the year before solar. These win over the quotation's.</div>
            {rows.length > 0 && rows.length < 6 && (
              <div style={{ ...hint, color: '#E9B949' }}>
                {6 - rows.length} bill{rows.length === 5 ? '' : 's'} short of a full year: the missing months fall back to estimates.
              </div>
            )}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
            <div>
              <div style={label}>Running cost (₹/year)</div>
              <input style={input} type="number" min="0" value={runningCost} onChange={e => setRunningCost(e.target.value)} placeholder="360Care, cleaning" />
            </div>
            <div>
              <div style={label}>Subsidy still to come (₹)</div>
              <input style={input} type="number" min="0" value={subsidy} onChange={e => setSubsidy(e.target.value)} placeholder="Blank once received" />
              <div style={hint}>Only when the upfront cost is already after subsidy.</div>
            </div>
            <div>
              <div style={label}>Expected on</div>
              <input style={input} type="date" value={subsidyOn} onChange={e => setSubsidyOn(e.target.value)} />
              {!subsidyOn && cfg.subsidy_assumed_on && (
                <div style={hint}>Blank: counted on {cfg.subsidy_assumed_on} (installation + 90 days).</div>
              )}
            </div>
          </div>
          {err && <div style={{ display: 'flex', gap: 8, alignItems: 'center', color: '#E55A5A', fontSize: '0.8rem' }}><AlertCircle size={13} /> {err}</div>}
          <div style={{ display: 'flex', gap: 8 }}>
            <button style={{ ...btn, background: '#E9B949', color: '#09111E', border: 'none', fontWeight: 700 }} onClick={save} disabled={saving}>
              <Check size={12} /> {saving ? 'Saving…' : 'Save'}
            </button>
            <button style={btn} onClick={() => { sync(cfg); setErr(null); setEditing(false); }} disabled={saving}><X size={12} /> Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}
