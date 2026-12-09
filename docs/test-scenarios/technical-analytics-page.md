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
| AP10 | Daily report | report without narrative | open | "No analysis for this day yet" | live | P2 | planned |
| AP11 | Electrical | coim_002 | Electrical tab | per-meter phase table + checks; inverter table | live | P0 | planned |
| AP12 | Gateway sections | coim_002, device scope on the gateway | Devices tab | drill-down ends with Energy Flow, Performance, Solar Resource, Utilization (the inverter's data) | live | P1 | planned |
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
