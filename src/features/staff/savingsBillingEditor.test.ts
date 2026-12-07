import { fetchResultText } from './SavingsBillingEditor';
import { billsPayload, projectionText } from './ProjectionInputsEditor';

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
      confidence: 'low' as const, basis: 'estimated', annualSavings: 68686 };
    expect(projectionText(p)).toMatch(/2033 \(.*2032 – beyond 25 years\), low confidence/);
    expect(projectionText({ ...p, breakEvenDate: null, earlyBreakEvenDate: null })).toBe('beyond 25 years, low confidence');
    expect(projectionText(null)).toBeNull();
  });
});
