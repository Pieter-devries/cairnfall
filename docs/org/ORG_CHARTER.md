# Cairnfall Studio - Organization & Governance Charter

Owned by `@doc-org`.

Cairnfall enforces strict separation of responsibilities across five departments reporting to `@studio-director`:

1. **Art Department (`@art-manager`)** - `@art-background`, `@art-models` (Sculta `.sculta` scripts + Rust `cairnfall-forge` + `.glb` loader), `@art-vfx`. Never mutates simulation state or imports `src/code/**`.
2. **Coding Department (`@coding-manager`)** - `@code-engine` (Rust grid/BFS/WASM ABI + JS bridge), `@code-gameplay` (Rust combat/orders/waves + JS mirror), `@code-ui` (mobile-first touch & desktop-second UX). Headless engine/gameplay modules strictly prohibit DOM/Canvas globals.
3. **Documentation Department (`@doc-manager`)** - `@doc-gdd`, `@doc-arch`, `@doc-org`.
4. **Research Department (`@research-manager`)** - 5 strictly read-only cheap scouts (`@research-td-mechanics`, `@research-mobile-ux`, `@research-rust-wasm`, `@research-sculta-3d`, `@research-local-systems`) running in `plan`/`sandbox` mode (`owns: []`).
5. **QA & Red-Team Department (`@qa-manager`)** - 5 adversarial red-team hunters (`@qa-sim-breaker`, `@qa-economy-exploiter`, `@qa-mobile-chaos`, `@qa-render-breaker`, `@qa-security-chaos`) incentivized by internal bug bounties and `qa/LEADERBOARD.md`. QA roles may **never** own or modify production code (`src/`, `crates/`, `assets/`, `styles/`, `index.html`).

Run `npm run check:hierarchy` to verify file ownership, import boundaries, forbidden globals, Research read-only locks, QA separation of powers, and Sculta->GLB asset parity automatically.
