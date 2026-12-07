import { fetchResultText, upfrontPrefill } from './SavingsBillingEditor';
import { billsPayload, coverText, incompleteRows, needsInputsPrompt, projectionText, toMonthInput } from './ProjectionInputsEditor';

// Scenarios: smart-solar-django-backend/docs/test-scenarios/discom-bill-entry.md (Fetch now)
describe('fetchResultText', () => {
  it('maps each reconcile outcome to a plain line', () => {
    expect(fetchResultText({ enabled: false })).toMatch(/not switched on/);
    expect(fetchResultText({ enabled: true, fetched: 1 })).toBe('Bill found and saved.');
    expect(fetchResultText({ enabled: true, fetched: 0, paid_no_amount: 1 })).toMatch(/already paid/);
    expect(fetchResultText({ enabled: true, period_mismatch: 1 })).toMatch(/different period/);
    expect(fetchResultText({ enabled: true, too_old: 1 })).toMatch(/too long ago/);
    expect(fetchResultText({ enabled: true, failed: 1 })).toMatch(/did not answer/);
    expect(fetchResultText({ enabled: true, fetched: 0, skipped: 1 })).toMatch(/Nothing to fetch/);
  });
});

// Scenarios: smart-solar-django-backend/docs/test-scenarios/seasonal-break-even.md (UI)
describe('projection inputs', () => {
  it('drops blank bill rows and parses units', () => {
    expect(billsPayload([{ period: 'Dec 2025', units: '1220' }, { period: '', units: '' }, { period: 'Feb 2026', units: '' }]))
      .toEqual([{ period: 'Dec 2025', units: 1220 }]);
  });

  it('describes the projected break-even with its range', () => {
    const p = { breakEvenDate: '2033-08-23', earlyBreakEvenDate: '2032-03-27', lateBreakEvenDate: null,
      confidence: 'low' as const, basis: 'estimated', nextYearSavings: 68686 };
    expect(projectionText(p)).toMatch(/2033 \(.*2032 – beyond 25 years\), low confidence/);
    expect(projectionText({ ...p, breakEvenDate: null, earlyBreakEvenDate: null })).toBe('beyond 25 years, low confidence');
    expect(projectionText(null)).toBeNull();
  });
});

describe('pre-solar bill months', () => {
  it('round-trips the stored month through the month picker', () => {
    expect(toMonthInput('Dec 2025')).toBe('2025-12');
    expect(toMonthInput('2025-12')).toBe('2025-12');
  });

  it('says which months a bill covers', () => {
    expect(coverText('2025-12')).toBe('covers mid-Oct – mid-Dec');
    expect(coverText('2026-02')).toBe('covers mid-Dec – mid-Feb');
    expect(coverText('')).toBeNull();
  });
});

describe('staff safeguards', () => {
  const inv = (upfrontSource?: 'staff' | 'quotation' | 'placeholder') => ({
    upfrontAmount: 300000, savedAmount: 0, paybackPercentage: 0, remainingInvestment: 300000,
    monthsToBreakEven: 0, breakEvenDate: 'Needs your system cost', upfrontSource,
  });

  it('pre-fills the upfront box only with a staff-entered cost', () => {
    expect(upfrontPrefill(inv('placeholder'))).toBe('');
    expect(upfrontPrefill(inv('quotation'))).toBe('');
    expect(upfrontPrefill(inv('staff'))).toBe('300000');
    expect(upfrontPrefill(inv())).toBe('300000');      // older backend: no source sent
  });

  it('asks for inputs only while the customer sees a rough range and nothing would fix it', () => {
    const cfg = { quotation: null, pre_solar_bills: [] } as any;
    const low = { confidence: 'low' } as any;
    expect(needsInputsPrompt(low, cfg)).toBe(true);
    expect(needsInputsPrompt({ confidence: 'medium' } as any, cfg)).toBe(false);
    expect(needsInputsPrompt(low, { ...cfg, quotation: { quote_number: 'Q' } })).toBe(false);
    expect(needsInputsPrompt(low, { ...cfg, pre_solar_bills: Array(6).fill({ period: 'Dec 2025', units: 1 }) })).toBe(false);
  });

  it('counts half-filled bill rows', () => {
    expect(incompleteRows([{ period: '2025-12', units: '' }, { period: '', units: '' }, { period: '2026-02', units: '900' }])).toBe(1);
    expect(incompleteRows([{ period: '', units: '500' }])).toBe(1);
  });
});
