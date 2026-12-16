# Solar forecast card — test scenarios

One Solar card on the Forecast tab (Forecast sub-tab) replaces the "Solar Generation Forecast" and
"Forecast vs Actual" cards. Window: Today / Last 7 days / Next days. Mockup:
https://claude.ai/artifact/TAC9Vwj1bVjGNWSVhL2ffz (Nov 18, 2026). KPI tiles are shared with the Load card
(`tabs/cardParts.tsx`).

Data: `forecast-accuracy` `timeseries` (15-min `slot_ts`, `actual_kw`, `predicted_kw`, `p10_kw`, `p90_kw`,
`physics_baseline_kw`; last 7 days plus the next 24 h) and the site's solar `forecast` rows (Next days, GHI).

Forecast switch, default **Auto** (owner 2026-12-15): finished slots show the day-ahead forecast, the running slot and
later the latest run. The latest run for a past slot was made ~25 s before it and already copied that slot's output
(its changes follow the previous slot's actual, corr 0.25, not the coming one, 0.06), so "Accuracy so far" and the
past line flattered it; for the hours ahead it is the better prediction. Same rule as the app (energy-summary).
Backtest and reasoning: `smart-solar-django-backend/docs/test-scenarios/solar-forecast-day-ahead-so-far.md`,
`360watts-ml-core/docs/solar-near-term-backtest-2026-12-15.md`. Users who picked Latest or Day-ahead keep their choice.

| # | Area | Given | When | Then | Type | P | Status |
|---|---|---|---|---|---|---|---|
| M1 | Model | timeseries rows for today, one slot still in progress | `todaySlots` | 15-min slots for the IST day; the in-progress slot has no actual; forecast kept for every slot | unit | P0 | passing |
| M2 | Model | slots with zero forecast and no actual before sunrise and after sunset | `trimNight` | leading/trailing night slots dropped, one slot of padding kept | unit | P1 | passing |
| M3 | Model | finished slots with actual and P50 | `todayKpis` | so far = Σ actual × 0.25; expected = Σ P50 of the whole day; diff % over finished slots only; slots inside P10–P90 counted | unit | P0 | passing |
| M4 | Model | 7 days of rows, today partial | `dailyTotals` | one row per IST day, oldest first; full days compare actual to P50 over the same slots; today flagged `partial` | unit | P0 | passing |
| M5 | Model | no P10/P90 on a slot | `todayKpis` / band | range left out, nothing invented | unit | P2 | passing |
| M6 | Model | forecast rows for the next days | `forecastDays` | next days only, forecast only, days without a forecast left out | unit | P1 | passing |
| M7 | Model | 48 h horizon cuts the last day off before sunset (last slot still has a forecast) | `forecastDays` | that day is left out, so a few morning hours never read as a whole-day forecast | unit | P0 | passing |
| M8 | Model | the backend sends `daily_range` {lo, hi} | `dailyTotals` / `forecastDays` | each day's range = P50 × lo / hi; no band (null, or lo ≤ 0) keeps the summed slot range | unit | P0 | passing |
| M9 | Model | rows carry `actual_ac_kw` (PV-AC) | `buildSlots` / `dailyTotals` | actual uses it; rows without it fall back to `actual_kw` (DC) so an older backend still works | unit | P0 | passing |
| M10 | Model | today's dot with a full yesterday | `todayDot` | x is the time of day (yesterday's tick at midnight to today's tick at the end of the day, clamped), y is the kWh so far; it meets the forecast dot at the end of the day if the forecast was right; with no usable yesterday it stays on Today | unit | P0 | passing |
| U1 | Card | today data | render | three KPI tiles (Generated so far, Expected today, Accuracy so far); one chart: Actual solid, Forecast (P50) dashed, Likely range band | unit | P0 | passing |
| U2 | Card | Last 7 days | click | chart shows daily kWh: Actual line through full days, a hollow dot for today so far on a dotted link from yesterday's actual to today's forecast, P50 dashed, range band; tiles total 6 full days | unit | P0 | passing |
| U3 | Card | Next days | click | forecast-only chart from the forecast rows after today; one tile per day | unit | P1 | passing |
| U4 | Card | any window | toggling | no refetch: windows reuse the loaded data; chart animation off; `tension` 0 | unit | P1 | passing |
| U5 | Card | GHI off by default | click "+ Sunlight (GHI)" | GHI drawn on a right axis (Today / Next days only) | unit | P2 | passing |
| U6 | Card | no timeseries | render | empty state, no crash | unit | P1 | passing |
| U7 | Card | Table view | click Table | Today: slot table with actual / P50 / Δ; Last 7 days: daily table; Next days: forecast table | unit | P2 | passing |
| U8 | Card | Last 7 days | click | a dotted link joins yesterday's actual to today's forecast dot; its tooltip line is hidden; the dot is drawn on it by the plugin | unit | P1 | passing |
| U9 | Card | Today / one day, backend sends `daily_range` | render | the Expected tile's "Likely" range is the day's forecast total x lo..hi (same as the Daily chart); without a band it stays the summed slot range; the chart's per-slot band is unchanged | unit | P1 | passing |
| U10 | Card | Daily window, site has a panel size | click Daily | "Per kW of panels" line = the day's actual kWh / panel kW on a right axis (kWh per kW), full days only; the table gets a column; no panel size: no line, axis or column | unit | P1 | passing |
| U11 | Card | Day window, site has a panel size | render | stepped "Per kW of panels (30 min)" line = each half hour's kWh / panel kW on the right axis; a half hour with an unmeasured or running slot is left out; not on forecast-only days; the table shows it once per half hour, on its first 15-min row | unit | P1 | passing |
| M11 | Model | rows carry `da_p50_kw` / `da_p10_kw` / `da_p90_kw` (day-ahead snapshot) | `withLead(ts, forecast, 'day')` | P50 / P10 / P90 come from the day-ahead columns; a slot with no day-ahead has no forecast (the latest run never leaks in, from the timeseries or the forecast rows); GHI and physics kept | unit | P0 | passing |
| M12 | Model | any rows | `withLead(..., 'latest')` | rows returned unchanged | unit | P0 | passing |
| M13 | Model | finished slots with and without `da_*`, the running slot, later slots | `withLead(..., 'auto', now)` | finished slots with a day-ahead value take it; a finished slot without one and every slot from the running one on keep the latest; forecast rows unchanged | unit | P0 | passing |
| U13 | Card | rows with `da_*`, no saved choice | render | Forecast = Auto: P50 day-ahead before now and latest after; Expected = day-ahead so far + latest ahead (27.5); Accuracy so far vs day-ahead (−28 %); subtitle "Day-ahead up to now, then the forecast made …"; nothing saved until the user picks | unit | P0 | passing |
| U12 | Card | Forecast switch (Auto / Latest / Day-ahead) | click Day-ahead | chart P50 + range, Expected, Accuracy so far and the Daily window all use the day-ahead forecast; the subtitle says "day-ahead forecast"; the choice persists; Next days unchanged | unit | P0 | passing |
| L1 | Live | coim_002, mid-day | open Forecast tab | tiles readable, actual stops at now, P50 runs to sunset, band shaded | live | P0 | planned |
| L2 | Live | | switch windows | instant, no spinner, no network call | live | P1 | planned |
| L3 | Live | dark mode | view | tiles and legend readable | live | P2 | planned |
| L4 | Live | Daily window | view through the day | today's hollow dot is at its true value: near the bottom just after midnight, about halfway across at noon IST at the kWh generated so far (below the dotted link until late), and on the forecast dot at the end of the day; label "x kWh"; hover shows "So far" | live | P1 | planned |
| L5 | Live | after the backend deploy | open the Solar card | the tiles' Accuracy for the last full days is about 3 points lower than before (AC, not DC, against the forecast); `forecast-accuracy` rows carry `actual_ac_kw` ≈ 0.97 × `actual_kw` | live | P0 | planned |
| L6 | Live | coim_002, Daily window | view in light and dark | the per-kW line is readable and separate from Actual; a day's value = its kWh / the site's panel kW | live | P1 | planned |
| L8 | Live | coim_002 today, Forecast = Auto | open the card | the P50 line before now equals the day-ahead line (switch to Day-ahead: no change before now) and after now equals Latest; same past line as the app's Power Today | live | P0 | planned |
| L7 | Live | coim_002, Dec 14 (Daily or Today on that day) | switch Latest ↔ Day-ahead | Day-ahead expected ≈ 26.6 kWh (actual 24.5 AC → about −8%), Latest ≈ 23.3 (+5%) | live | P0 | planned |
