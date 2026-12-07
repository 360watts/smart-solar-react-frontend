export type SectionKey = 'customer' | 'site' | 'appliances' | 'billing';

const filled = (v: unknown) => v !== null && v !== undefined && v !== '' && v !== 0;

/** Fields that count toward each section's "n of m filled" strip. */
export const SITE_FIELDS = [
  'display_name', 'latitude', 'longitude', 'capacity_kw', 'inverter_capacity_kw',
  'commissioned_on',
] as const;

export interface OnboardingData {
  owner: { first_name?: string; email?: string; mobile_number?: string; address?: string } | null;
  site: Record<string, any> | null;
  profile: Record<string, any> | null;
}

/**
 * A section with total 0 has nothing required of this person or site. `withCustomer: false` is for
 * people who can't see customer details. The Savings & Billing manual entry is optional: never counted.
 */
export function sectionProgress(d: OnboardingData, withCustomer = true): Record<SectionKey, { filled: number; total: number }> {
  const count = (vals: unknown[]) => ({ filled: vals.filter(filled).length, total: vals.length });
  const o = d.owner ?? {};
  const s = d.site ?? {};
  const p = d.profile ?? {};
  const gridTied = s.grid_type !== 'off_grid';
  return {
    customer: count(withCustomer ? [o.first_name, o.email, o.mobile_number, o.address] : []),
    // off-grid sites have no net metering, so no commissioning date or EB account
    site: count(SITE_FIELDS.filter(k => gridTied || k !== 'commissioned_on').map(k => s[k])),
    // appliances: any answer counts, including an explicit "none" (0 is a real answer here)
    appliances: {
      filled: [p.num_ac_units, p.num_geysers, p.num_ev_chargers, p.ac_units_on_inverter]
        .filter(v => v !== null && v !== undefined).length,
      total: 4,
    },
    billing: count(gridTied ? [s.eb_consumer_number, s.eb_registered_mobile] : []),
  };
}
