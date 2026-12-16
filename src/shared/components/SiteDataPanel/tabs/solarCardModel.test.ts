import { buildSlots, dailyTotals, forecastDays, istMidnight, todayDot, todayKpis, trimNight, withLead, DAY_MS, SLOT_MS, type SolarSlot } from './solarCardModel';

// scenarios: docs/test-scenarios/solar-forecast-card.md (M1-M5)
const DAY = Date.UTC(2026, 10, 17, 18, 30); // Nov 18 00:00 IST
const iso = (ms: number) => new Date(ms).toISOString();
const slot = (o: Partial<SolarSlot>): SolarSlot => ({ ms: 0, actual: null, p10: null, p50: null, p90: null, physics: null, ghi: null, ...o });

describe('solarCardModel', () => {
  it('istMidnight finds the IST day start', () => {
    expect(istMidnight(DAY + 13 * 3_600_000)).toBe(DAY);
    expect(istMidnight(DAY - 1)).toBe(DAY - DAY_MS);
  });

  it('M1 builds the day; the in-progress slot has no actual', () => {
    const t0 = DAY + 12 * 3_600_000;
    const ts = [0, 1, 2].map(i => ({ slot_ts: iso(t0 + i * SLOT_MS), actual_kw: 2, predicted_kw: 2.5, p10_kw: 1.5, p90_kw: 3 }));
    const now = t0 + 2 * SLOT_MS + 60_000;
    const s = buildSlots(DAY, DAY + DAY_MS, ts, [{ forecast_for: iso(t0), p50_kw: 9, ghi_input_wm2: 700 }], now);
    expect(s).toHaveLength(96);
    const i = 48;
    expect(s[i].actual).toBe(2);
    expect(s[i].p50).toBe(2.5);      // accuracy series wins
    expect(s[i].ghi).toBe(700);      // GHI from the forecast rows
    expect(s[i + 2].actual).toBeNull();
    expect(s[i + 2].p50).toBe(2.5);
  });

  it('M2 trims the night, one slot of padding', () => {
    const s = [0, 0, 1, 2, 0, 0].map((v, i) => slot({ ms: i, p50: v }));
    expect(trimNight(s).map(x => x.ms)).toEqual([1, 2, 3, 4]);
  });

  it('M3 today KPIs', () => {
    const s = [
      slot({ actual: 2, p50: 2, p10: 1, p90: 3 }),
      slot({ actual: 4, p50: 2, p10: 1, p90: 3 }),
      slot({ p50: 4, p10: 2, p90: 6 }),
    ];
    const k = todayKpis(s);
    expect(k.soFar).toBeCloseTo(1.5);
    expect(k.expected).toBeCloseTo(2);
    expect(k.diffPct).toBe(50);
    expect(k.inBand).toBe(1);
    expect(k.scored).toBe(2);
    expect(k.lo).toBeCloseTo(1);
    expect(k.hi).toBeCloseTo(3);
  });

  it('M5 no band: range left out', () => {
    const k = todayKpis([slot({ actual: 1, p50: 1 })]);
    expect(k.lo).toBeNull();
    expect(k.scored).toBe(0);
  });

  it('M4 daily totals: full days compare like for like, today partial', () => {
    const now = DAY + 12 * 3_600_000;
    const yday = DAY - DAY_MS + 12 * 3_600_000;
    const ts = [
      { slot_ts: iso(yday), actual_kw: 4, predicted_kw: 8, p10_kw: 4, p90_kw: 12 },
      { slot_ts: iso(yday + SLOT_MS), actual_kw: null, predicted_kw: 8 },          // gap: not counted
      { slot_ts: iso(now - SLOT_MS), actual_kw: 2, predicted_kw: 2 },
      { slot_ts: iso(now + 3_600_000), actual_kw: null, predicted_kw: 4 },          // future: today's forecast
    ];
    const d = dailyTotals(ts, now);
    expect(d).toHaveLength(7);
    expect(d[5]).toMatchObject({ ms: DAY - DAY_MS, actual: 1, p50: 2, p10: 1, p90: 3, partial: false });
    expect(d[6].partial).toBe(true);
    expect(d[6].actual).toBeCloseTo(0.5);
    expect(d[6].p50).toBeCloseTo(1.5);
    expect(d[0].actual).toBe(0);
  });

  it('M6 forecast days: next days only, forecast only, empty days skipped', () => {
    const now = DAY + 12 * 3_600_000;
    const f = [
      { forecast_for: iso(DAY + 13 * 3_600_000), p50_kw: 9 },                                   // today: not a next day
      { forecast_for: iso(DAY + DAY_MS + 12 * 3_600_000), p50_kw: 4, p10_kw: 2, p90_kw: 6 },
      { forecast_for: iso(DAY + DAY_MS + 20 * 3_600_000), p50_kw: 0 },                          // night: day is complete
      { forecast_for: iso(DAY + 3 * DAY_MS + 12 * 3_600_000), p50_kw: 8 },
      { forecast_for: iso(DAY + 3 * DAY_MS + 20 * 3_600_000), p50_kw: 0 },
    ];
    const d = forecastDays(f, now);
    expect(d.map(x => x.ms)).toEqual([DAY + DAY_MS, DAY + 3 * DAY_MS]);
    expect(d[0]).toMatchObject({ actual: null, future: true, p50: 1, p10: 0.5, p90: 1.5 });
    expect(d[1].p10).toBeNull();
  });

  it('M7 forecast days: a day cut off before sunset (48 h horizon) is left out', () => {
    const now = DAY + 12 * 3_600_000;
    const f = [
      { forecast_for: iso(DAY + DAY_MS + 12 * 3_600_000), p50_kw: 4 },
      { forecast_for: iso(DAY + DAY_MS + 20 * 3_600_000), p50_kw: 0 },
      { forecast_for: iso(DAY + 2 * DAY_MS + 9 * 3_600_000), p50_kw: 3 },                       // last slot still sunny: partial
    ];
    expect(forecastDays(f, now).map(x => x.ms)).toEqual([DAY + DAY_MS]);
  });

  it('M8 daily range: with a backend band the range is P50 x lo/hi; without one the slot sums stay', () => {
    const t0 = DAY + 12 * 3_600_000;
    const ts = [0, 1].map(k => ({ slot_ts: iso(t0 + k * SLOT_MS), actual_kw: 2, predicted_kw: 4, p10_kw: 1, p90_kw: 9 }));
    const now = DAY + DAY_MS + 3_600_000;          // the next IST day, so the rows above are a full past day
    const day = (b?: any) => dailyTotals(ts, now, 2, b)[0];
    expect(day().p10).toBeCloseTo(0.5);            // 2 slots x 1 kW x 0.25 h: summed slots
    const d = day({ lo: 0.75, hi: 1.25 });
    expect(d.p10).toBeCloseTo(d.p50 * 0.75);
    expect(d.p90).toBeCloseTo(d.p50 * 1.25);
    expect(day({ lo: 0, hi: 1 }).p10).toBeCloseTo(0.5);   // an unusable band is ignored
    const fc = [0, 1].map(k => ({ forecast_for: iso(DAY + DAY_MS + 12 * 3_600_000 + k * SLOT_MS), p50_kw: 4, p10_kw: 1, p90_kw: 9 }))
      .concat([{ forecast_for: iso(DAY + DAY_MS + 20 * 3_600_000), p50_kw: 0, p10_kw: 0, p90_kw: 0 }]);
    const f = forecastDays(fc, DAY + 3_600_000, 3, { lo: 0.8, hi: 1.2 })[0];
    expect(f.p90).toBeCloseTo(f.p50 * 1.2);
  });

  it('M9 actual is PV-AC when the backend sends it, the DC reading otherwise', () => {
    const t0 = DAY + 12 * 3_600_000;
    const mk = (extra: object) => [0, 1].map(k => ({ slot_ts: iso(t0 + k * SLOT_MS), actual_kw: 2, predicted_kw: 2, ...extra }));
    const now = DAY + DAY_MS + 3_600_000;
    expect(dailyTotals(mk({ actual_ac_kw: 1.9 }), now, 2)[0].actual).toBeCloseTo(0.95);   // 2 slots x 1.9 kW x 0.25 h
    expect(dailyTotals(mk({}), now, 2)[0].actual).toBeCloseTo(1.0);                         // older backend: DC
    const s = buildSlots(DAY, DAY + DAY_MS, mk({ actual_ac_kw: 1.9 }), [], now);
    expect(s[48].actual).toBe(1.9);
  });

  it('M10 the dot for today sits at its true value: x is the time of day, y the kWh so far', () => {
    const mk = (o: any) => ({ ms: 0, partial: false, future: false, actual: null, p10: null, p90: null, p50: 0, ...o });
    const prev = mk({ actual: 20, p50: 22 });
    const today = (actual: number) => mk({ partial: true, actual, p50: 30 });
    expect(todayDot([prev, today(0)], 1, 0)).toEqual({ x: 0, y: 0, link: true });         // midnight: yesterday's tick, nothing generated
    expect(todayDot([prev, today(16)], 1, 0.5)).toEqual({ x: 0.5, y: 16, link: true });   // noon: halfway across, at the real 16 kWh
    expect(todayDot([prev, today(30)], 1, 1)).toEqual({ x: 1, y: 30, link: true });       // end of day: on the forecast dot
    expect(todayDot([prev, today(6)], 1, 7)?.x).toBe(1);                                  // clamped
    expect(todayDot([today(6)], 0, 0.5)).toEqual({ x: 0, y: 6, link: false });            // no yesterday: stays on Today
    expect(todayDot([mk({ actual: null, p50: 22 }), today(6)], 1, 0.5)?.link).toBe(false); // yesterday has no data
    expect(todayDot([prev, today(6)], 5, 0.5)).toBeNull();
  });
});

// ── Solar dip reasons: docs/test-scenarios/solar-dip-reasons.md (Z) ──
import { eventLines, eventSpans, type SolarEvent } from './solarCardModel';

describe('solar dip reasons', () => {
  const day0 = Date.parse('2026-12-01T18:30:00Z');   // 2 Dec 00:00 IST
  const slots = Array.from({ length: 96 }, (_, i) => ({ ms: day0 + i * 15 * 60_000, actual: 1, p10: null, p50: 1, p90: null, physics: null, ghi: null }));
  const at = (h: number, m: number) => new Date(day0 + (h * 60 + m) * 60_000).toISOString();
  const ev = (kind: string, start: string, end: string | null, staff = true): SolarEvent => ({
    kind, start, end, title: `T ${kind}`, body: 'Solar fell from 3.0 kW to 1.2 kW at 10:30 and was back 15 minutes later. The grid and your inverter were working normally.',
    ...(staff ? { staff: { detail: 'Grid up, recovered in 15 min.', lost_kwh: 0.45, incident_id: kind === 'power_cut' ? 12375 : null } } : {}),
  });

  it('Z1 places an event on its slots', () => {
    const [s] = eventSpans([ev('cloud', at(10, 30), at(10, 45))], slots as any, day0 + 86_400_000);
    expect([s.i0, s.i1]).toEqual([42, 42]);
  });

  it('Z2 multi-slot and open events', () => {
    const [cut, open] = eventSpans([ev('power_cut', at(11, 45), at(12, 15)), ev('checking', at(13, 0), null)], slots as any, day0 + (14 * 60 + 5) * 60_000);
    expect([cut.i0, cut.i1]).toEqual([47, 48]);
    expect([open.i0, open.i1]).toEqual([52, 56]);   // runs to now (14:05)
  });

  it('Z3 events of other days are skipped', () => {
    expect(eventSpans([ev('cloud', '2026-11-30T05:00:00Z', '2026-11-30T05:15:00Z')], slots as any, day0)).toEqual([]);
    expect(eventSpans(undefined, slots as any, day0)).toEqual([]);
  });

  it('Z4 tooltip lines: reason, wrapped body, staff line with the incident', () => {
    const spans = eventSpans([ev('power_cut', at(11, 45), at(12, 15))], slots as any, day0 + 86_400_000);
    const lines = eventLines(spans, 48);
    expect(lines[0]).toBe('Why: T power_cut');
    expect(lines.every(l => l.length <= 80)).toBe(true);
    expect(lines.join(' ')).toContain('Staff: Grid up, recovered in 15 min. Incident #12375.');
    expect(eventLines(spans, 46)).toEqual([]);
  });

  it('Z9 a cut with a cloud after it: the also line reaches the tooltip', () => {
    const e = { ...ev('power_cut', at(11, 45), at(12, 15)), staff: { detail: 'Grid off (GRID-001). Lost ~1.4 kWh (cut 0.4, cloud 1.0). Also: Cloudy after the power came back, 12:15 – 12:45.', lost_kwh: 1.4, incident_id: null } };
    const lines = eventLines(eventSpans([e], slots as any, day0 + 86_400_000), 48);
    expect(lines.join(' ')).toContain('(cut 0.4, cloud 1.0). Also: Cloudy after the power came back');
    expect(lines.every(l => l.length <= 80)).toBe(true);
  });

  it('Z5 customer-shaped events (no staff) give no staff line', () => {
    const spans = eventSpans([ev('cloud', at(10, 30), at(10, 45), false)], slots as any, day0 + 86_400_000);
    expect(eventLines(spans, 42).some(l => l.startsWith('Staff'))).toBe(false);
  });

  it('M11 day-ahead takes the da_* columns; a slot without one gets no forecast, never the latest run', () => {
    const t0 = DAY + 12 * 3_600_000;
    const ts = [
      { slot_ts: iso(t0), actual_kw: 1, predicted_kw: 2, p10_kw: 1, p90_kw: 3, physics_baseline_kw: 2.5, da_p50_kw: 2.6, da_p10_kw: 1.5, da_p90_kw: 3.4 },
      { slot_ts: iso(t0 + SLOT_MS), actual_kw: 1, predicted_kw: 2, p10_kw: 1, p90_kw: 3 },
    ];
    const forecast = [{ forecast_for: iso(t0 + SLOT_MS), p50_kw: 2, p10_kw: 1, p90_kw: 3, ghi_input_wm2: 500 }];
    const v = withLead(ts, forecast, 'day');
    const s = buildSlots(t0, t0 + 2 * SLOT_MS, v.ts, v.forecast, t0 + DAY_MS);
    expect([s[0].p50, s[0].p10, s[0].p90, s[0].physics]).toEqual([2.6, 1.5, 3.4, 2.5]);
    expect([s[1].p50, s[1].p10, s[1].p90, s[1].ghi]).toEqual([null, null, null, 500]);
  });

  it('M13 auto: finished slots take day-ahead (latest when a slot has none), the running slot on stays latest', () => {
    const t0 = DAY + 12 * 3_600_000;
    const row = (ms: number, da: boolean) => ({ slot_ts: iso(ms), actual_kw: 1, predicted_kw: 2, p10_kw: 1, p90_kw: 3,
      ...(da ? { da_p50_kw: 2.6, da_p10_kw: 1.5, da_p90_kw: 3.4 } : {}) });
    const ts = [row(t0, true), row(t0 + SLOT_MS, false), row(t0 + 2 * SLOT_MS, true), row(t0 + 3 * SLOT_MS, true)];
    const forecast = [{ p50_kw: 2 }];
    const v = withLead(ts, forecast, 'auto', t0 + 2 * SLOT_MS + 60_000);     // slots 0-1 finished, slot 2 running
    expect(v.ts.map(r => r.predicted_kw)).toEqual([2.6, 2, 2, 2]);
    expect([v.ts[0].p10_kw, v.ts[0].p90_kw]).toEqual([1.5, 3.4]);
    expect(v.forecast).toBe(forecast);
  });

  it('M12 latest returns the rows unchanged', () => {
    const ts = [{ predicted_kw: 2 }], forecast = [{ p50_kw: 2 }];
    const v = withLead(ts, forecast, 'latest');
    expect(v.ts).toBe(ts);
    expect(v.forecast).toBe(forecast);
  });
});
