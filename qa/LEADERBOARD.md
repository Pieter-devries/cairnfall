# Cairnfall - Adversarial QA Bug Bounty Leaderboard (Season 1)

Generated automatically by `npm run qa:leaderboard` from `qa/bounties.json`. Owned by `@qa-manager`.

| Rank | Hunter | Title | Points | S0 | S1 | S2 | S3 | Confirmed/Fixed | Invalid | Hit Rate |
| ---: | :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| #1 | `@qa-render-breaker` | Exploit Hunter | **1100** | 0 | 1 | 2 | 0 | 3 | 0 | 100% |
| #2 | `@qa-mobile-chaos` | First Blood | **200** | 0 | 0 | 0 | 2 | 2 | 0 | 100% |
| #3 | `@qa-economy-exploiter` | Unblooded | **0** | 0 | 0 | 0 | 0 | 0 | 0 | — |
| #4 | `@qa-security-chaos` | Unblooded | **0** | 0 | 0 | 0 | 0 | 0 | 0 | — |
| #5 | `@qa-sim-breaker` | Unblooded | **0** | 0 | 0 | 0 | 0 | 0 | 0 | — |

## Recent Bounties

| ID | Hunter | Sev | Status | Points | Title | Target | Repro |
| :--- | :--- | :---: | :--- | ---: | :--- | :--- | :--- |
| BUG-005 | `@qa-mobile-chaos` | S3 | fixed | 50 | Mobile badge wrap and desktop 5-tower grid orphan button | `styles/main.css` | `On 390x844 badges wrap onto 2 lines; on 1440x900 2-column dock leaves signature tower as an orphan in row 3.` |
| BUG-004 | `@qa-mobile-chaos` | S3 | fixed | 150 | Mobile 390x844 crops bottom corner tiles and side glacier rocks | `src/art/renderer.js` | `Emulate 390x844, select a faction, observe far-left/right bottom tiles & glacier rocks cropped past viewport edges.` |
| BUG-003 | `@qa-render-breaker` | S2 | fixed | 200 | Missing /favicon.ico causes HTTP 404 console error on load | `index.html` | `Load http://127.0.0.1:4173 and inspect DevTools Network/Console: GET /favicon.ico returns 404.` |
| BUG-002 | `@qa-render-breaker` | S2 | fixed | 300 | Canvas backing buffer exceeds CSS layout height by 52 CSS px | `src/main.js` | `At 390x844 DPR 2: backing 780x1396 (390x698 CSS eq) vs CSS 390x646 (+52px vertical squash, glAspect 0.5587 vs cssAspect 0.6037).` |
| BUG-001 | `@qa-render-breaker` | S1 | fixed | 600 | Desktop 1440x900 clips bottom rows and half of Ice Sanctum | `src/art/renderer.js` | `Open http://127.0.0.1:4173 at 1440x900, select Stormforge, observe bottom edge of snow plateau & Ice Sanctum clipped below y=900.` |
