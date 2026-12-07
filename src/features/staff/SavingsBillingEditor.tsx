import React, { useEffect, useState } from 'react';
import { DollarSign, Edit3, Check, X, RefreshCw, AlertCircle, Download } from 'lucide-react';
import { apiService, SiteSavingsData, UpdateSavingsRecordPayload } from '../../services/api';
import ProjectionInputsEditor, { projectionText } from './ProjectionInputsEditor';

const PAYMENT_STATUS_OPTIONS = [
  { value: 'due', label: 'Due' },
  { value: 'paid', label: 'Paid' },
  { value: 'overdue', label: 'Overdue' },
];

// Official bill fields: form key, payload key, label, hint.
const BILL_FIELDS = [
  { key: 'importKwh', payload: 'bill_import_kwh', label: 'Units imported (kWh)', hint: 'Import reading for this period' },
  { key: 'exportKwh', payload: 'bill_export_kwh', label: 'Units exported (kWh)', hint: 'Export reading for this period' },
  { key: 'closingBankedKwh', payload: 'bill_closing_banked_kwh', label: 'Banked units carried forward (kWh)', hint: 'Closing banked units at the end of this period' },
] as const;
type BillKey = typeof BILL_FIELDS[number]['key'];

/** Plain-language line for the "fetch now" result (backend reconcile_eb_bills counters). */
export const fetchResultText = (r: Record<string, any>): string => {
  if (r.enabled === false) return 'Bill fetching is not switched on for this server.';
  if (r.fetched) return 'Bill found and saved.';
  if (r.paid_no_amount) return 'TANGEDCO says the last bill is already paid, but gave no amount. Enter it from the bill.';
  if (r.period_mismatch) return 'TANGEDCO returned a bill for a different period, so it was not saved.';
  if (r.too_old) return 'This period closed too long ago to fetch. Enter the bill by hand.';
  if (r.failed) return 'TANGEDCO did not answer. Try again later.';
  return 'Nothing to fetch: this period already has a bill, or the site has no consumer number.';
};

// Where "home use" (the bill-without-solar quantity) came from (backend consumption.basis).
const BASIS_LABEL: Record<string, string> = {
  bill: 'from the bill',
  whole_house: 'whole-house meters',
  inverter_ev: 'inverter + EV only',
};

/** What the upfront box starts with: only a staff-entered cost, so saving another field can't store the placeholder
 *  or the quotation's figure as an entered cost. */
export const upfrontPrefill = (inv: SiteSavingsData['investment']): string =>
  (inv.upfrontSource ?? 'staff') === 'staff' && inv.upfrontAmount != null ? String(inv.upfrontAmount) : '';

const fmt = (n: number | null | undefined, decimals = 2) =>
  n == null ? '—' : n.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

interface Props {
  siteId: string;
}

export default function SavingsBillingEditor({ siteId }: Props) {
  const [data, setData] = useState<SiteSavingsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [ebBill, setEbBill] = useState('');
  const [investment, setInvestment] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('due');
  const [walletKwh, setWalletKwh] = useState('');
  const [anchor, setAnchor] = useState('');
  const [readingDate, setReadingDate] = useState('');
  const [bill, setBill] = useState<Record<BillKey, string>>({ importKwh: '', exportKwh: '', closingBankedKwh: '' });
  const [fetching, setFetching] = useState(false);
  const [fetchMsg, setFetchMsg] = useState<string | null>(null);

  const syncFields = (d: SiteSavingsData) => {
    setAnchor(d.billingAnchor ?? '');
    setWalletKwh(d.energyWallet ? String(d.energyWallet.balanceKwh) : '');
    setEbBill(d.electricityBill.amount != null ? String(d.electricityBill.amount) : '');
    setInvestment(upfrontPrefill(d.investment));
    setPaymentStatus(d.electricityBill.status || 'due');
    const dc = d.electricityBill.discom;
    setReadingDate(dc?.readingDate ?? '');
    setBill({
      importKwh: dc?.importKwh != null ? String(dc.importKwh) : '',
      exportKwh: dc?.exportKwh != null ? String(dc.exportKwh) : '',
      closingBankedKwh: dc?.closingBankedKwh != null ? String(dc.closingBankedKwh) : '',
    });
  };

  const handleFetchNow = async () => {
    setFetching(true);
    setFetchMsg(null);
    try {
      const res = await apiService.fetchBillNow(siteId);
      setFetchMsg(fetchResultText(res.result || {}));
      if (res.data) { setData(res.data); syncFields(res.data); }
    } catch (e: any) {
      setFetchMsg(e?.message || 'Could not reach the server.');
    } finally {
      setFetching(false);
    }
  };

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiService.getSiteSavings(siteId);
      setData(res);
      syncFields(res);
    } catch (e: any) {
      setError(e?.message || 'Failed to load savings data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [siteId]);

  const handleSave = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      const payload: UpdateSavingsRecordPayload = {};
      if (ebBill !== '') payload.eb_bill_amount = parseFloat(ebBill);
      if (investment !== '') payload.upfront_investment = parseFloat(investment);
      payload.payment_status = paymentStatus;
      // Only send when changed, so saving a bill doesn't overwrite the ledger.
      const current = data?.energyWallet?.balanceKwh;
      if (walletKwh !== '' && parseFloat(walletKwh) !== current) payload.wallet_balance_kwh = parseFloat(walletKwh);
      // Official bill figures: send only what changed; an emptied field is cleared.
      const dc = data?.electricityBill.discom;
      if (readingDate !== (dc?.readingDate ?? '')) payload.bill_reading_date = readingDate || null;
      for (const f of BILL_FIELDS) {
        const before = dc?.[f.key] != null ? String(dc[f.key]) : '';
        if (bill[f.key] !== before) payload[f.payload] = bill[f.key] === '' ? null : parseFloat(bill[f.key]);
      }
      if (anchor && anchor !== (data?.billingAnchor ?? '')) {
        // Config first: the cycle boundaries the record is built from depend on the anchor.
        await apiService.updateBillingConfig(siteId, { billing_anchor: anchor });
      }
      const res = await apiService.updateSavingsRecord(siteId, payload);
      setData(res);
      syncFields(res);
      setEditing(false);
    } catch (e: any) {
      setSaveError(e?.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    if (data) syncFields(data);
    setSaveError(null);
    setEditing(false);
  };

  // ── Styles ────────────────────────────────────────────────────────────────

  const container: React.CSSProperties = {
    fontFamily: '"Fira Code", "Fira Code", monospace',
    background: '#09111E',
    border: '1px solid rgba(233,185,73,0.18)',
    borderRadius: 4,
    padding: 20,
    position: 'relative',
    overflow: 'hidden',
  };

  const badge: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    fontSize: '0.75rem',
    fontWeight: 700,
    letterSpacing: '0.12em',
    color: '#E9B949',
    background: 'rgba(233,185,73,0.1)',
    border: '1px solid rgba(233,185,73,0.3)',
    borderRadius: 2,
    padding: '3px 8px',
  };

  const pulse: React.CSSProperties = {
    width: 6,
    height: 6,
    borderRadius: '50%',
    background: '#E9B949',
    animation: 'sbe-pulse 1.8s ease-in-out infinite',
  };

  const sectionLabel: React.CSSProperties = {
    fontSize: '0.75rem',
    fontWeight: 700,
    letterSpacing: '0.14em',
    color: 'rgba(255,255,255,0.3)',
    textTransform: 'uppercase' as const,
    marginBottom: 6,
  };

  const valueAmt: React.CSSProperties = {
    fontSize: '1.1rem',
    fontWeight: 400,
    color: '#E9B949',
    letterSpacing: '-0.01em',
  };

  const valueMuted: React.CSSProperties = {
    fontSize: '0.9rem',
    color: 'rgba(255,255,255,0.55)',
  };

  const divider: React.CSSProperties = {
    height: 1,
    background: 'rgba(255,255,255,0.07)',
    margin: '16px 0',
  };

  const inputStyle: React.CSSProperties = {
    fontFamily: '"Fira Code", "Fira Code", monospace',
    background: 'rgba(255,255,255,0.05)',
    border: '1px solid rgba(233,185,73,0.35)',
    borderRadius: 2,
    color: '#E9B949',
    fontSize: '0.95rem',
    padding: '6px 10px',
    width: '100%',
    outline: 'none',
    boxSizing: 'border-box' as const,
  };

  const selectStyle: React.CSSProperties = {
    ...inputStyle,
    color: 'rgba(255,255,255,0.85)',
    cursor: 'pointer',
    appearance: 'none' as const,
  };

  const btnPrimary: React.CSSProperties = {
    fontFamily: '"Fira Code", "Fira Code", monospace',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    padding: '7px 14px',
    background: '#E9B949',
    color: '#09111E',
    border: 'none',
    borderRadius: 2,
    fontSize: '0.8rem',
    fontWeight: 700,
    letterSpacing: '0.05em',
    cursor: 'pointer',
  };

  const btnGhost: React.CSSProperties = {
    fontFamily: '"Fira Code", "Fira Code", monospace',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    padding: '7px 14px',
    background: 'transparent',
    color: 'rgba(255,255,255,0.45)',
    border: '1px solid rgba(255,255,255,0.12)',
    borderRadius: 2,
    fontSize: '0.8rem',
    fontWeight: 600,
    cursor: 'pointer',
  };

  const statusColor = (s: string) => s === 'paid' ? 'var(--brand-green)' : s === 'overdue' ? '#E55A5A' : '#E9B949';

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <>
      <style>{`
        @keyframes sbe-pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.3; }
        }
      `}</style>
      <div style={container}>
        {/* Subtle corner accent */}
        <div style={{
          position: 'absolute', top: 0, right: 0, width: 60, height: 60,
          background: 'radial-gradient(circle at top right, rgba(233,185,73,0.06) 0%, transparent 70%)',
          pointerEvents: 'none',
        }} />

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <DollarSign size={14} color="#E9B949" strokeWidth={2.5} />
            <span style={{ fontSize: '0.82rem', fontWeight: 700, letterSpacing: '0.06em', color: 'rgba(255,255,255,0.8)', textTransform: 'uppercase' as const }}>
              Savings &amp; Billing
            </span>
            <span style={badge}>
              <span style={pulse} />
              OPTIONAL · MANUAL ENTRY
            </span>
          </div>
          {!editing && !loading && !error && (
            <div style={{ display: 'flex', gap: 8 }}>
              <button style={btnGhost} onClick={handleFetchNow} disabled={fetching}
                title="Ask TANGEDCO for this period's bill once, now">
                <Download size={13} /> {fetching ? 'Fetching…' : 'Bill received — fetch now'}
              </button>
              <button style={btnGhost} onClick={load} title="Refresh" disabled={loading}>
                <RefreshCw size={13} />
              </button>
              <button style={btnGhost} onClick={() => setEditing(true)}>
                <Edit3 size={13} /> Edit
              </button>
            </div>
          )}
        </div>

        {loading && (
          <div style={{ color: 'rgba(255,255,255,0.3)', fontSize: '0.82rem', padding: '12px 0' }}>
            Loading...
          </div>
        )}

        {error && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#E55A5A', fontSize: '0.82rem', padding: '8px 0' }}>
            <AlertCircle size={13} /> {error}
          </div>
        )}

        {data && !loading && (
          <>
            {/* Billing period */}
            <div style={{ marginBottom: 14 }}>
              <div style={sectionLabel}>Billing Period</div>
              <div style={{ ...valueMuted, fontSize: '0.82rem' }}>{data.electricityBill.period}</div>
            </div>

            <div style={divider} />

            {/* Energy snapshot */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', gap: 12, marginBottom: 14 }}>
              {[
                { label: `Home use (${BASIS_LABEL[data.consumption.basis ?? ''] ?? 'meters'})`, val: `${fmt(data.consumption.totalUnitsWithoutSolar, 1)} kWh` },
                { label: 'Solar Gen', val: `${fmt(data.consumption.solarUnits, 1)} kWh` },
                { label: 'EB Import', val: `${fmt(data.consumption.ebImportUnits, 1)} kWh` },
                { label: 'EB Export', val: `${fmt(data.consumption.ebExportUnits, 1)} kWh` },
                { label: 'EV Units', val: `${fmt(data.consumption.evUnits, 1)} kWh` },
              ].map(({ label, val }) => (
                <div key={label}>
                  <div style={sectionLabel}>{label}</div>
                  <div style={{ ...valueMuted, fontSize: '0.8rem' }}>{val}</div>
                </div>
              ))}
            </div>

            <div style={divider} />

            {/* Financial figures */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
              <div>
                <div style={sectionLabel}>Bill Without Solar</div>
                <div style={valueAmt}>₹{fmt(data.savings.billWithoutSolar)}</div>
              </div>
              <div>
                <div style={sectionLabel}>Calculated Savings</div>
                <div style={{ ...valueAmt, color: 'var(--brand-green)' }}>₹{fmt(data.savings.savingsAmount)}</div>
              </div>
              <div>
                <div style={sectionLabel}>Savings %</div>
                <div style={valueMuted}>{fmt(data.savings.savingsPercentage, 1)}%</div>
              </div>
              <div>
                <div style={sectionLabel}>Break-even</div>
                <div style={valueMuted}>
                  {data.investment.monthsToBreakEven > 0
                    ? `${data.investment.monthsToBreakEven} months`
                    : data.investment.breakEvenDate || '—'}
                </div>
                {projectionText(data.investment.projection) && (
                  <div style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.35)', marginTop: 4 }}>
                    {projectionText(data.investment.projection)}
                  </div>
                )}
              </div>
            </div>

            <div style={divider} />

            {/* Editable fields */}
            {editing ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div>
                  <div style={sectionLabel}>EB Bill Amount (₹)</div>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    style={inputStyle}
                    value={ebBill}
                    onChange={e => setEbBill(e.target.value)}
                    placeholder="Actual EB bill from TANGEDCO"
                  />
                </div>
                <div>
                  <div style={sectionLabel}>Upfront Investment (₹, after subsidy)</div>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    style={inputStyle}
                    value={investment}
                    onChange={e => setInvestment(e.target.value)}
                    placeholder="What the customer paid, net of the PM Surya Ghar subsidy"
                  />
                  <div style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.35)', marginTop: 4 }}>
                    If the subsidy hasn't arrived yet, still enter the cost after subsidy and add the amount under
                    "Subsidy still to come" below. Leave blank to use the linked quotation.
                  </div>
                </div>
                <div>
                  <div style={sectionLabel}>Latest EB bill date</div>
                  <input type="date" style={inputStyle} value={anchor} onChange={e => setAnchor(e.target.value)} />
                  <div style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.35)', marginTop: 4 }}>
                    The date printed on your most recent TANGEDCO bill. Billing periods run 2 months from it.
                  </div>
                </div>
                <div>
                  <div style={sectionLabel}>Energy Wallet — credit brought into this period (kWh)</div>
                  <input
                    type="number"
                    step="0.001"
                    style={inputStyle}
                    value={walletKwh}
                    onChange={e => setWalletKwh(e.target.value)}
                    placeholder="Banked units on the previous TANGEDCO bill"
                  />
                  <div style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.35)', marginTop: 4 }}>
                    Enter the banked units carried forward on the bill BEFORE {data.electricityBill.period}.
                    This period's own surplus is added automatically when the next period starts.
                  </div>
                </div>
                <div>
                  <div style={sectionLabel}>From the TANGEDCO bill</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    <div>
                      <div style={{ ...sectionLabel, letterSpacing: '0.06em' }}>Meter reading date</div>
                      <input type="date" style={inputStyle} value={readingDate} onChange={e => setReadingDate(e.target.value)} />
                    </div>
                    {BILL_FIELDS.map(f => (
                      <div key={f.key}>
                        <div style={{ ...sectionLabel, letterSpacing: '0.06em' }}>{f.label}</div>
                        <input
                          type="number"
                          step="0.001"
                          min={f.key === 'closingBankedKwh' ? undefined : 0}
                          style={inputStyle}
                          value={bill[f.key]}
                          onChange={e => setBill(b => ({ ...b, [f.key]: e.target.value }))}
                          placeholder={f.hint}
                        />
                      </div>
                    ))}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.35)', marginTop: 4 }}>
                    Copy these from the bill for {data.electricityBill.period}. When the next period starts, the banked
                    units you enter here become the wallet balance, instead of our estimate.
                  </div>
                </div>
                <div>
                  <div style={sectionLabel}>Payment Status</div>
                  <select style={selectStyle} value={paymentStatus} onChange={e => setPaymentStatus(e.target.value)}>
                    {PAYMENT_STATUS_OPTIONS.map(o => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                </div>
                {saveError && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#E55A5A', fontSize: '0.8rem' }}>
                    <AlertCircle size={13} /> {saveError}
                  </div>
                )}
                <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                  <button style={btnPrimary} onClick={handleSave} disabled={saving}>
                    <Check size={13} /> {saving ? 'Saving…' : 'Save'}
                  </button>
                  <button style={btnGhost} onClick={handleCancel} disabled={saving}>
                    <X size={13} /> Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                <div>
                  <div style={sectionLabel}>EB Bill Amount</div>
                  <div style={valueMuted}>
                    {data.electricityBill.amount > 0 ? `₹${fmt(data.electricityBill.amount)}` : '— (not entered)'}
                  </div>
                </div>
                <div>
                  <div style={sectionLabel}>Upfront Investment</div>
                  <div style={valueAmt}>₹{fmt(data.investment.upfrontAmount)}</div>
                  {data.investment.upfrontSource && data.investment.upfrontSource !== 'staff' && (
                    <div style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.35)', marginTop: 4 }}>
                      {data.investment.upfrontSource === 'quotation' ? 'from the linked quotation' : 'placeholder: enter the real cost'}
                    </div>
                  )}
                </div>
                <div>
                  <div style={sectionLabel}>Cumulative Savings</div>
                  <div style={{ ...valueAmt, color: 'var(--brand-green)' }}>₹{fmt(data.investment.savedAmount)}</div>
                </div>
                {data.electricityBill.discom && Object.values(data.electricityBill.discom).some(v => v != null) && (
                  <div>
                    <div style={sectionLabel}>From the TANGEDCO bill</div>
                    <div style={{ ...valueMuted, fontSize: '0.8rem', lineHeight: 1.6 }}>
                      {data.electricityBill.discom.readingDate && <div>Read on {data.electricityBill.discom.readingDate}</div>}
                      <div>
                        Import {fmt(data.electricityBill.discom.importKwh, 1)} · Export {fmt(data.electricityBill.discom.exportKwh, 1)} kWh
                      </div>
                      <div>Banked units carried forward: {fmt(data.electricityBill.discom.closingBankedKwh, 1)} kWh</div>
                    </div>
                  </div>
                )}
                {data.energyWallet && (
                  <div>
                    <div style={sectionLabel}>Energy Wallet (brought in)</div>
                    <div style={valueMuted}>
                      {fmt(data.energyWallet.balanceKwh, 1)} kWh
                      <span style={{ color: 'rgba(255,255,255,0.3)' }}>
                        {' '}→ {fmt(data.energyWallet.projectedBalanceKwh, 1)} {data.energyWallet.projectedFromBill ? 'from the bill' : 'projected'}
                      </span>
                    </div>
                  </div>
                )}
                <div>
                  <div style={sectionLabel}>Payment Status</div>
                  <div style={{ ...valueMuted, color: statusColor(data.electricityBill.status), fontWeight: 700, fontSize: '0.82rem', letterSpacing: '0.08em', textTransform: 'uppercase' as const }}>
                    {data.electricityBill.status}
                  </div>
                </div>
              </div>
            )}

            <div style={divider} />
            <ProjectionInputsEditor siteId={siteId} onSaved={load} projection={data.investment.projection} />

            {fetchMsg && (
              <div role="status" style={{ marginTop: 16, fontSize: '0.8rem', color: 'rgba(255,255,255,0.6)' }}>
                {fetchMsg}
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
