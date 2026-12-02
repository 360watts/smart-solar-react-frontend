# Test scenarios: solar dip reasons (staff Solar card)

Design: `smart-solar-django-backend/docs/superpowers/specs/2026-12-02-solar-dip-reasons-design.md` (D6, D11)
Backend scenarios: `smart-solar-django-backend/docs/test-scenarios/solar-dip-reasons.md`
Code: `src/shared/components/SiteDataPanel/tabs/solarCardModel.ts` (`eventSpans`, `eventLines`), `SolarCard.tsx`
Tests: `solarCardModel.test.ts` (Z1–Z5), `SolarCard.test.tsx` (Z6–Z7)

Data: `GET /sites/<id>/forecast-accuracy/` → `solar_events` (staff only, last 7 days, with `staff {detail, lost_kwh, incident_id}`).

| # | Area | Given | When | Then | Type | P | Status |
|---|---|---|---|---|---|---|---|
| Z1 | Placement | Cloud 10:30–10:45 | spans | one slot (10:30) | unit | P0 | passing |
| Z2 | Placement | Cut 11:45–12:15; open check from 13:00, now 14:05 | spans | slots 11:45–12:00; 13:00–14:00 | unit | P0 | passing |
| Z3 | Placement | Event on another day, or no `solar_events` | spans | none | unit | P0 | passing |
| Z4 | Tooltip | Hover a cut slot | footer | "Why: …", wrapped reason, "Staff: … Incident #N." | unit | P1 | passing |
| Z5 | Tooltip | Customer-shaped event (no `staff`) | footer | no staff line | unit | P2 | passing |
| Z6 | Card | Today with a power cut | render | list "Why solar changed" with time, title, staff detail, incident number; top padding for the dots | unit | P0 | passing |
| Z7 | Card | No events | render | no list | unit | P1 | passing |
| Z9 | Tooltip | A cut with a cloud after it (backend `also`) | hover | staff line carries "(cut a, cloud b)" and "Also: Cloudy after the power came back…", wrapped | unit | P1 | passing |
| Z8 | Card | Daily or Next-days window | render | no markers (15-min day view only) | manual | P2 | planned |

## Live verification

| # | Check | Status |
|---|---|---|
| L1 | coim_002 Solar card: shading + lettered dots line up with the dips; list matches the app's markers | planned |
| L2 | Past day (‹): events of that day shown | planned |
| L3 | Incident number matches the Events tab entry | planned |
