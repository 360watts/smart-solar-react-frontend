# History tab redesign (test scenarios)

- Spec: docs/superpowers/specs/2026-11-19-history-tab-redesign-design.md
- Mockups A3 + C: https://claude.ai/artifact/SuAi4BH4Egw26t4jdaHEVz
- Dec 15 layout (answer first, solar/home overlap, three-panel chart, comparison table, alerts button): https://claude.ai/artifact/GvTx1GpS6R6TeEn4MNDPmg
- Data:
  - `GET /sites/<id>/household/day/` and `/household/daily/` (backend docs/test-scenarios/household-history.md)
  - `GET /sites/<id>/events/`
- Code: `tabs/HistoryTab.tsx`, `tabs/historyModel.ts`, `tabs/HistoryCalendar.tsx`
- This doc replaces the Nov 19 `history-power-flow-card.md`. Its rows H1–H6 belonged to the old Power Flow card, which is gone.

| # | Area | Given | When | Then | Type | P | Status |
|---|---|---|---|---|---|---|---|
| M1 | Model | now 11:30 IST Nov 19 | periodRange today/7d/30d, offset 0 and -1 | IST day strings; 7d = Nov 13–19; -1 = Nov 6–12 | unit | P0 | passing |
| M2 | Model | 3 whole days + 1 inverter-only day | totals | basis whole, counted 3 of 4, sums only whole days | unit | P0 | passing |
| M3 | Model | no whole days | totals | basis inverter, counted = days with a home figure | unit | P0 | passing |
| M4 | Model | slots for yesterday | slotsToFlows until the same clock time | kWh = kW × 0.25 for slots before the time | unit | P0 | passing |
| M5 | Model | incident Nov 15–17, range Nov 13–19 | buildFlags | one amber flag, dates 15, 16, 17 | unit | P0 | passing |
| M6 | Model | day coverage 0.6, battery 40–45% | buildFlags | gap flag (grey), battery flag (amber); checks 3 | unit | P1 | passing |
| M7 | Model | totals + previous | sentence | headline "The home has run / ran N% on its own power …" and "It was M% …"; inverter basis says "The inverter circuits" | unit | P1 | passing |
| M8 | Model | 30-day range starting Wednesday | calendarCells | 2 blank cells first (Monday start); levels 0–4; grid metric inverted | unit | P1 | passing |
| M9 | Model | custom Aug 22–Nov 19 (90 days), offset -1 | customRange, weeks | len 90, steps back 90 days; 13 weekly rows summing their days; balance check flags a >5% gap | unit | P1 | passing |
| M10 | Model | 3 "Device Offline" incidents (2 devices, 1 open) + 1 info incident | buildFlags | one row per title: "Device Offline · 3 times", time span, devices, "1 still open"; info row grey; open groups first | unit | P0 | passing |
| M12 | Model | 2 whole days (home 30 and 20) + 1 inverter-only day | perDay(totals) | the average day: home 25, own % unchanged; one day stays as it is | unit | P0 | passing |
| M13 | Model | a running day whose newest slot lacks the meter reading | slotsToFlows | still whole home; an earlier missing slot, or a single slot, is not | unit | P0 | passing |
| M11 | Model | full days, today, a 60%-coverage day | avgPerKw | average of the full days only; none = null | unit | P1 | passing |
| U1 | Tab | Today data | render | alerts button on the toolbar; the headline (own %) and the solar/home overlap first, then the chart and the comparison table | unit | P0 | passing |
| U2 | Tab | 7 days | click "7 days" | daily stacked bars; solar made as dots | unit | P0 | passing |
| U3 | Tab | 30 days | click "30 days" | calendar, 30 day buttons; clicking one shows its panel | unit | P0 | passing |
| U4 | Tab | 7 days, 30 days | render | figures are the average finished day (today left out), from whole-home days only: "Average day from the N of M finished days with whole-home readings" | unit | P0 | passing |
| U5 | Tab | site without a meter | render | "Inverter circuits only" label; the comparison table still shows | unit | P1 | passing |
| U6 | Tab | ‹ pressed | click | requests move one period back; › disabled at offset 0 | unit | P1 | passing |
| U7 | Tab | Inverter detail on | toggle | inverter output and inverter-side load lines added to the Today chart | unit | P2 | passing |
| U8 | Tab | Table view | click Table | table with the same rows | unit | P2 | passing |
| U9 | Tab | Pick dates, From set 90 days back | change | weekly bars ("Week of …"), 13 of them; ≤ 60 days stays daily | unit | P1 | passing |
| U10 | Tab | solar made ≠ home + battery + exported by > 5% | render | "Figures don't fully balance" note with the gap | unit | P2 | removed (Dec 16: replaced by the balance strip U24–U29) |
| U12 | Tab | backend sends `panel_kw` | Today, 7 days, Table, hover | "Solar per kW of panels" comparison row (so far / average of full days), table column (Today: once per half hour), tooltip line; no panel size: none of them | unit | P1 | passing |
| U13 | Tab | Today or bar chart | click a legend name; drag across the chart | Today is plain unfilled lines, each at its own value; the series hides or shows and the axis rescales; drag zooms in, Reset Zoom or another period restores | unit | P1 | passing |
| U15 | Tab | Today | render | one chart, three panels sharing the time axis: solar made and home used on top, the home's sources in the middle, battery % at the bottom | unit | P1 | passing |
| U16 | Tab | issues in the period | click the alerts button | the list opens (3 rows, then Show all); no issues: "All clear · 3 checks" | unit | P1 | passing |
| U14 | Tab | backend sends `estimate_note` | Today, 7 days | the note shows under the headline, only when the totals are whole-home (U17) | unit | P1 | passing |
| U17 | Tab | site has a grid-board meter, today counted as inverter circuits only (Dec 16: meter 115 silent since 14:30 the day before, so the two-meter estimate can't run) | Today | says "Grid-board meter readings are missing, so only the inverter circuits are counted."; no "estimated from two meters" note (it contradicted the headline) | unit | P0 | passing |
| U18 | Flow | hover or keyboard focus on any slice | Today | a tooltip by the slice: its name, kWh, share of solar made (top row) or of home use (bottom row), one plain sentence | unit | P0 | removed (Dec 16: replaced by the balance strip U24–U29) |
| U19 | Flow | hover "To the home" or "From solar" | Today | both slices stay lit, the rest dim: they are the same energy | unit | P1 | removed (Dec 16: replaced by the balance strip U24–U29) |
| U20 | Flow | solar made − its three destinations is 0–6% of solar | Today | the grey slice is "Inverter losses" (DC → AC conversion), not "not accounted for"; over 6% keeps "not accounted for" | unit | P1 | removed (Dec 16: replaced by the balance strip U24–U29) |
| U21 | Flow | bought from grid more than the home's "From grid" (Dec 16 09:00: 2.3 vs 1.5 kWh) | Today | the grid tooltip and the footer say how much was bought and that the rest charged the battery or ran the inverter itself | unit | P0 | removed (Dec 16: replaced by the balance strip U24–U29) |
| U22 | Flow | the headline % | hover | says how it is worked out: (solar + battery to the home) ÷ home use | unit | P2 | passing |
| U23 | Flow | the gap that lines the rows up (top: home use not covered by solar; bottom: solar the home didn't use) | hover or focus | drawn as a dashed outline holding the row's total; tooltip says what it stands for with kWh and %; the slices it stands for in the other row stay lit | unit | P1 | removed (Dec 16: replaced by the balance strip U24–U29) |
| U24 | Balance | any period with readings | render | one strip: in (solar made + bought + battery out) on the left, out (home used + exported + battery in) on the right, totals at both ends, a badge in the middle | unit | P0 | passing |
| U25 | Balance | in − out between 0 and the allowance (the inverter's measured 110 W standby × hours counted + 0.3 kWh for counter rounding) | render | the gap is a grey striped "Inverter use" block on the out side; verdict "Adds up" | unit | P0 | passing |
| U26 | Balance | in − out above the allowance | render | the gap is an amber block on the out side; verdict "N kWh unaccounted for"; the line under the strip says a reading on the out side is probably missing | unit | P0 | passing |
| U27 | Balance | out more than in | render | amber block on the in side; verdict "N kWh missing on the in side" | unit | P0 | passing |
| U28 | Balance | hover, keyboard focus or tap a block | use | the line under the strip names it with its kWh; leaving puts back the default line | unit | P1 | passing |
| U29 | Balance | 7 or 30 days | render | figures are the average day; the allowance uses 24 h | unit | P1 | passing |
| U30 | Tab | 7 days or picked dates (Dec 16: solar made ~32 kWh set the one kWh axis to 35, home use 3–7 kWh squashed into the bottom fifth) | render | two panels on one day axis: solar made on its own scale on top, the home's stacked sources below filling their own height; the running day (or week) is labelled "so far", its bars paler and its solar dot hollow | unit | P1 | planned |

## Live verification

| # | Given | Check | Then | P | Status |
|---|---|---|---|---|---|
| L1 | coim_002 Today | compare with the Load card's All view | home within 2% | P0 | planned |
| L2 | coim_002, 30 days | look | days before Oct 23 greyed; note shows N of 30 | P0 | planned |
| L3 | switching periods, ‹ › | use | instant after the first load (5-min cache) | P1 | planned |
| L4 | a site without a meter | look | inverter-only label everywhere | P1 | planned |
| L5 | light and dark mode, 390 px wide | look | readable, the calendar fits, no sideways page scroll | P1 | planned |
| L8 | coim_002 Today and 7 days, mouse, Tab key and touch over each block | use | the strip matches the inverter counters (pv, buy, sell, charge, discharge, load); a normal night shows "Adds up"; measure the real overnight standby and set the allowance from it (Dec 16: measured 110 W over 31 nights, set; no conversion-loss term needed) | P1 | planned |
| L7 | coim_002 Today, "From grid" on and off, drag to zoom | look | solar and battery readable with grid hidden; zoom and reset work | P1 | planned |
| L6 | coim_002 as an operator and as staff | open History | Solar per kW = solar made ÷ the site's panel kW | P1 | planned |
