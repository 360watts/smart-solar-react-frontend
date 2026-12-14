# Test scenarios — Technical Analytics page (`/analytics`)

Backend design and API scenarios: `smart-solar-django-backend/docs/superpowers/specs/2026-12-09-technical-analytics-design.md`,
`smart-solar-django-backend/docs/test-scenarios/technical-analytics.md`. Unit tests: `src/features/staff/Analytics/__tests__/scope.test.ts`.

| ID | Area | Given | When | Then | Type | P | Status |
|----|------|-------|------|------|------|---|--------|
| AP1 | Window | 24h / 7d / 30d | windowRange | start = now − 1 / 7 / 30 days | unit | P0 | passing |
| AP2 | Window | custom, end before start, missing date, > 31 days | windowRange | null (page asks for a valid range) | unit | P0 | passing |
| AP3 | Format | 45 / 125 / 3000 min | fmtMinutes | "45 min" / "2 h 5 min" / "2 d" | unit | P2 | passing |
| AP4 | Tone | coverage 99 / 80 / 10 / null | coverageTone | good / warn / bad / none | unit | P1 | passing |
| AP5 | Scope | `?device=<id>` in the URL | open page | device scope, Devices tab = drill-down | live | P0 | planned |
| AP6 | Scope | site-less device | Devices / Electrical tabs | its own vitals only; no inverter energy or grid sections, no error | live | P1 | planned |
| AP7 | Devices | site scope | click a gateway or meter row | URL gets `device=<id>`, drill-down opens; browser Back returns to the site | live | P1 | planned |
| AP8 | Devices | site scope | click a plug row | `?plug=<id>` and its drill-down opens (power, why it stopped, pattern, coverage heatmap) | live | P2 | planned |
| AP9 | Daily report | site with reports | Daily Report tab | newest date picked; summary, analysis (markdown), device table for day / 7d / 30d | live | P0 | planned |
| AP10 | Daily report | report without narrative | open | "No analysis for this day yet" | live | P2 | removed (Dec 9: written analysis dropped, owner: patterns + metrics only) |
| AP11 | Electrical | coim_002 | Electrical tab | per-meter phase table + checks; inverter table | live | P0 | planned |
| AP12 | Gateway sections | coim_002, device scope on the gateway | Devices tab | drill-down ends with the Energy Flow at the window's end (last hour read, no polling) and a link to the Energy & inverter tab; window totals only in that tab | live | P1 | planned |
| AP14 | Gateway sections | removed 2026-12-09 | Grid Reliability and Power Quality cards replaced by the grid section (AP18) | not applicable | live | P1 | removed |
| AP15 | Gateway sections | device scope on a meter | Devices / Electrical tabs | no energy or grid sections (they belong to the gateway) | live | P1 | planned |
| AP16 | Tabs | old link `?tab=energy` or `?tab=grid` | open | falls back to the Devices tab | live | P3 | planned |
| AP13 | Access | employee or viewer | `/analytics` | hidden (feature `analytics` is admin-only) | live | P1 | planned |
| AP18 | Electrical | coim_002 with trip limits read | Electrical tab | grid section: trip table, voltage chart with dashed limit lines, power cuts, other grid events | live | P0 | planned |
| AP17 | Scope | device silent the whole window | silentRange(window, last reading) | same-length window ending at its last reading; null without a last reading | unit | P1 | passing |
| AP19 | Picker | site with gateway, meter and plugs | open the Device picker, then the site's Devices table | the picker lists gateways and meters only (owner, Dec 9: plugs only under the site); each plug is a row in the site's Devices table and clicking it sets `?plug=<id>`; while a plug is open it stays in the picker so the select is not blank | live | P1 | planned |
| AP20 | Silent device | device or plug silent through the whole window up to now | open it | opens on its last active period, banner "has sent nothing since …" with a back link to the current window; Devices table shows Silent since | live | P0 | planned |
| AP21 | Why it stopped | silent plug | open it | plain verdict (only this device or others too, power cut or not, switched off after use / dropped while in use / can't tell, poller signal), last readings and the other devices' status | live | P1 | planned |
| AP22 | Pattern | plug with earlier silences | open it | drops while in use, silent % over 30 days, trend ("—" under 3 drops), list of quiet spells newest first | live | P1 | planned |
| AP23 | Needs attention | site with a silent plug, a near-trip phase and cuts | open /analytics | strip lists problems, checks and notes, worst first; a plug switched off after use is a note; plug coverage is never flagged (plugs are powered off between uses) | unit + live | P0 | passing (unit) |
| AP24 | Devices tab | site rows | open Devices | five tiles (reporting, gateway & meter data, longest gap, restarts, open incidents); table sorted problems first with a status pill and a window strip per device; "Needs attention" filter | unit + live | P0 | passing (unit) |
| AP25 | Electrical | trip limits read | open Electrical | one bar per phase + frequency: trip zones, supply band, lowest→highest, "N V to trip" coloured by margin | live | P1 | planned |
| AP26 | Energy & inverter | site with one PV string, battery, forecast | open the tab | tiles with vs-previous; string chart draws only live strings and names idle ones; battery charge-range bars; inverter temp; forecast table; heatsink hidden when constant | live | P0 | planned |
| AP27 | Plug pattern | 3+ silences | open a plug | bars of silences by IST start hour, in-use drops darker | unit + live | P2 | passing (unit) |
| AP28 | Drill-down time ranges | meter 47 (4 readings a second), 30-day window | open its drill-down | Sample intervals subtitle names the span its 2,000 readings cover (~8 min, IST times); Interval tile says "median of the last 8 min of data"; Link and memory subtitle shows the window and an hour without heartbeats plots 0 (span helper: `__tests__/span.test.ts`) | unit + live | P1 | written |
