import { fetchResultText } from './SavingsBillingEditor';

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
