# Cairnfall - Adversarial QA & Internal Bug Bounty Program

Owned by `@qa-manager` (Bounty Triage Judge).

## 1. Adversarial Mandate & Separation of Powers
The QA & Red-Team Department exists solely to **break the code, simulation, 3D pipeline, live GPU WebGL2/WASM browser runtime, and studio governance controls**.
- **Strict Separation of Powers:** QA roles may **never** own or modify production code (`src/**`, `crates/**`, `assets/**`, `styles/**`, `index.html`). Pre-execution `.agents/hooks.json` (`scripts/agent-hook-guard.mjs`) and merge-time `scripts/verify-hierarchy.mjs` enforce this boundary automatically.
- **Live Browser Ownership:** `@qa-render-breaker` and `@qa-mobile-chaos` jointly own live GPU WebGL2 rendering verification and in-browser `dist/cairnfall_sim.wasm` validation across mobile portrait (`390x844`) and desktop wide (`1440x900`).

## 2. Red-Team Roster
| Hunter Role | Scope | Own PoC Directory |
| :--- | :--- | :--- |
| `@qa-sim-breaker` | Rust `cairnfall-sim`, WASM C-ABI, BFS anti-blocking, NaN/Inf/overflow, Rust/JS lockstep | `qa/redteam/sim/**` |
| `@qa-economy-exploiter` | Gold/lives exploits, sell/upgrade refunds, post-defeat mutations, unbeatable maze cheese | `qa/redteam/economy/**` |
| `@qa-mobile-chaos` | Live mobile/desktop browser UX, in-browser WASM verification, touch/pinch/orbit races, overflow | `qa/redteam/mobile/**` |
| `@qa-render-breaker` | Live GPU WebGL2 shaders/silhouettes, `.sculta`/`.glb` fuzzing, camera seams, Canvas2D fallback | `qa/redteam/render/**` |
| `@qa-security-chaos` | `dev-server.mjs` traversal/encoding, hook-guard/hierarchy bypass attempts, CLI fuzzing | `qa/redteam/security/**` |

## 3. Severity Tiers & Bounty Points
| Tier | Base Points | Qualification Criteria |
| :--- | ---: | :--- |
| **`S0` Critical** | **1,000** | Crash/panic/hang, Rust↔WASM↔JS corruption or desync, infinite gold/lives exploit, unplayable soft-lock, security/hook bypass |
| **`S1` High** | **500** | Anti-blocking or creep-trapping bypass, broken mobile touch/camera control, game-breaking combat/economy math bug, silent data loss |
| **`S2` Medium** | **200** | Reproducible edge-case logic bug, HUD/confirm-bar staleness, non-critical render/GLB defect, GC/FPS regression |
| **`S3` Low** | **50** | Minor polish or usability defect with deterministic repro |

### Stackable Bonuses (awarded on `confirmed` / `fixed` bounties only)
| Tag | Bonus | Criteria |
| :--- | ---: | :--- |
| `first-blood` | **+100** | First confirmed bug in a subsystem, wave, or module |
| `poc-test` | **+150** | Includes an automated failing PoC test committed under `qa/redteam/<area>/` |
| `lockstep-diff` | **+200** | Demonstrates a divergence between Rust/WASM and JS fallback |
| `cross-dept` | **+100** | Defect crosses a department interface boundary (e.g. Art ↔ Coding, WASM ABI ↔ JS) |

## 4. Anti-Gaming Penalties
To incentivize high-signal adversarial hunting and prevent spam:
- **No deterministic repro → Rejected (`0 pts`):** `@qa-manager` cannot triage a bounty to `confirmed` or `fixed` without non-empty `repro`.
- **`duplicate` → `0 pts`**
- **`invalid` (false positive / non-bug / hallucinated claim) → `-50 pts`**
- **`scope-violation` (attempting to edit production code) → `-200 pts`** (plus blocked by `.agents/hooks.json`)

## 5. CLI Workflow
```bash
# Submit a finding
npm run qa:bounty -- submit --hunter qa-sim-breaker --severity S1 --title "..." --target "crates/cairnfall-sim/src/sim.rs" --repro "qa/redteam/sim/poc.test.js" --tags "first-blood,poc-test"

# Triage as @qa-manager (updates qa/bounties.json and regenerates qa/LEADERBOARD.md)
npm run qa:bounty -- triage --id BUG-001 --status confirmed --notes "Reproduced on main"

# Refresh leaderboard or verify ledger integrity
npm run qa:leaderboard
npm run qa:verify
```
