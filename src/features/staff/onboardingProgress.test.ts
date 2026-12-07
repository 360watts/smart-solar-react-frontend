import { sectionProgress } from './onboardingProgress';

const empty = { owner: null, site: null, profile: null };

describe('sectionProgress', () => {
  it('reports nothing filled for an empty site', () => {
    const p = sectionProgress(empty);
    expect(p.customer).toEqual({ filled: 0, total: 4 });
    expect(p.site).toEqual({ filled: 0, total: 6 });
    expect(p.billing).toEqual({ filled: 0, total: 2 }); // EB account only: savings entry is optional
  });

  it('treats 0 and empty string as unfilled for site/customer fields', () => {
    const p = sectionProgress({ ...empty, site: { capacity_kw: 0, display_name: '' }, owner: { email: '' } });
    expect(p.site.filled).toBe(0);
    expect(p.customer.filled).toBe(0);
  });

  it('counts an explicit 0 appliance answer, and does not require notes', () => {
    const profile = { num_ac_units: 0, num_geysers: 0, num_ev_chargers: 0, ac_units_on_inverter: 0, appliance_notes: null };
    expect(sectionProgress({ ...empty, profile }).appliances).toEqual({ filled: 4, total: 4 });
  });

  it('asks nothing about EB or commissioning for an off-grid site', () => {
    const p = sectionProgress({ ...empty, site: { grid_type: 'off_grid' } });
    expect(p.billing).toEqual({ filled: 0, total: 0 });
    expect(p.site.total).toBe(5);
  });

  it('leaves customer out for people who cannot see it', () => {
    expect(sectionProgress(empty, false).customer).toEqual({ filled: 0, total: 0 });
  });
});
