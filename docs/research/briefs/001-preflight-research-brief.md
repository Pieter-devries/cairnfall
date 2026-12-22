# Preflight Research Brief 001 — Setup, Boundaries & High-Leverage Ideas

- **Owner:** `@research-manager`
- **Status:** Verified preflight synthesis
- **Audience:** `@studio-director`, `@art-manager`, `@coding-manager`, `@doc-manager`

## 1. Cheap Read-Only Research Arm Enforcement
- Antigravity Markdown frontmatter (`tools:`) is **not** enforced as a tool restriction in `agy`. Real read-only enforcement uses:
  - Headless scouts launched via `node scripts/research-scout.mjs --role <research-*> --prompt "..."` wrapping:
    `agy --mode plan --sandbox --model gemini-4-hydrogen-medium --effort low --disable-slash-commands --output-format json --json-schema docs/research/scout_report.schema.json --print-timeout 60s --print="<prompt>"`
  - Pre-execution defense-in-depth via `.agents/hooks.json` (`scripts/agent-hook-guard.mjs`) blocking writes and mutating shell commands for `research-*` specialists during `/swarm`.
  - Offline/fallback bulk scanning via local Ollama (`ollama:gemma4`, `"think": false`) to stay zero-API-key.
- Always treat timed-out or failed scouts as `status: "not_run"` (never silently as "nothing found"). Keep max concurrency around 3 scouts.

## 2. Core Architecture & Performance Boundary
- **Keep Rust-WASM sim (`cairnfall-sim`) + instanced WebGL2 + DOM/CSS mobile HUD.**
  - `dist/cairnfall_sim.wasm` compiles to ~58 KB release binary (vs 6-15+ MB for full Bevy WASM bundles) and avoids mobile Safari WebGL2/DPR/shader-compile pitfalls.
  - Native benchmarks (`cargo run --release -p cairnfall-sim --bin bench`): ~0.76 µs/BFS recompute and ~1.11 µs/combat tick (~14,963x realtime @ 60 Hz).
  - Pre-execution `.agents/hooks.json` + merge-time `scripts/verify-hierarchy.mjs --diff-role <roleId>` keep parallel `/swarm` worktrees strictly inside `CODEOWNERS` boundaries.

## 3. Forma / Sculta 3D Asset Pipeline Boundary
- Upstream **Sculta** (`wrong-nebula/sculta`, formerly `forma-3d`, npm `sculta-3d` / `forma-3d`) is `GPL-3.0-or-later`.
- Keep Sculta strictly as an **offline CLI/MCP asset tool** compiling `.sculta` → `--scene` multi-node `.glb` (+ zero-GPU multi-view `.png` inspection sheets), never linked as a Cargo dependency.
- `crates/cairnfall-forge` is the zero-dependency offline fallback compiling the shared Sculta-Pipe subset (`box`, `cyl`, `cone`, `sphere`, `move`, `rot`, `scale`, `mat`, `units`, `\`, `at=[...]`). `scripts/build-models.mjs` auto-selects upstream `sculta` if present on `PATH`, else `cairnfall-forge`.

## 4. High-Leverage Ideas to Steal

### From Top Tower Defense Games
- **Open-grid mazing TD:** Anti-blocking BFS validation, active ground-creep trap prevention, creep turn-delay bunching for AoE synergy, and optional early-wave/risk sends (*Kingdom Rush* style) for bonus shards + income.
- **Infinitode 2 & Mindustry (Mobile Touch Mazing):**
  - Two-tap confirm + live flow-field path ghost (already started in `controller.js`).
  - Hold-and-drag wall painting with `+48px` finger-offset reticle so the player's thumb never hides the active cell.
  - Saved/flippable maze corner blueprints so mobile players can stamp zig-zags without 30 tiny taps.
  - Pause-while-mazing and up-to-4x speed controls.
- **Bloons TD 6:** Add an **Elite** auto-switch targeting mode (`Strong` normally, switching to `First` once any creep passes 75% path progress) alongside `First / Last / Close / Strong`.
- **Elemental TD 2 / Gem TD / Thronefall:** Crisp color-coded 3-tier upgrade silhouettes, adjacent elemental synergy auras (e.g., Brine + Arc-Mast overload), and an uncluttered bottom thumb-zone dock.

### From Proven Local Workflows
- **Twin-track Monte Carlo balance harness** (50 golden seeds + exploratory seeds, 95% Wilson CI) inside `cairnfall-sim --bin bench`.
- **Gate 0 contact sheets:** Visually inspect a montage of all tower/creep silhouettes at mobile zoom before wiring new waves.
- **Gate 4 mobile (`390x844`) & desktop (`1440x900`) screenshots** + static mobile overflow/viewport guard (`interactive-widget=resizes-content`).
- **Well-lit `doctor` + touched-file fast checks** before every `/swarm` merge.
