# Cairnfall - Research Department Index

Owned by `@research-manager`.

The Research Arm operates strictly read-only leaf scouts pinned to cheap, fast models (`gemini-4-hydrogen-medium`, `--effort low`, `--mode plan --sandbox`, with `ollama:gemma4` as offline fallback). Only `@research-manager` writes synthesized briefs under `docs/research/`.

## Artifacts
- [Scout Report JSON Schema](scout_report.schema.json) — Required structured output contract for headless scouts (`ok` / `partial` / `not_run`).
- [Brief 001 — Preflight Research Brief](briefs/001-preflight-research-brief.md) — Verified setup, Sculta boundary, Rust-WASM architecture, and cross-game/system ideas to steal.

## Read-Only Scout Specialists (`owns: []`)
| Role ID | Focus | Mode / Model |
| :--- | :--- | :--- |
| `research-td-mechanics` | Open-grid mazing TD, Infinitode 2, Elemental TD 2, Gem TD, BTD6, Kingdom Rush mechanics | `plan` / `sandbox` / `gemini-4-hydrogen-medium` (`low`) |
| `research-mobile-ux` | Touch mazing ergonomics, finger-offset drag, blueprint stamps, thumb-zone HUDs | `plan` / `sandbox` / `gemini-4-hydrogen-medium` (`low`) |
| `research-rust-wasm` | Rust-WASM size/perf, linear-memory ABI, WebGL2 instancing, iOS Safari hazards | `plan` / `sandbox` / `gemini-4-hydrogen-medium` (`low`) |
| `research-sculta-3d` | Sculta-Pipe idioms, `--scene` multi-node GLB exports, `cairnfall-forge` parity | `plan` / `sandbox` / `gemini-4-hydrogen-medium` (`low`) |
| `research-local-systems` | Reusable local balancer harnesses, visual gates, mobile checks, dev tooling | `plan` / `sandbox` / `gemini-4-hydrogen-medium` (`low`) |

## Invoking a Scout
```bash
node scripts/research-scout.mjs --role research-td-mechanics --prompt "Summarize early-wave risk-reward pacing in Kingdom Rush vs Infinitode 2" --dry-run
```
Drop `--dry-run` to execute via `agy` (max 3 concurrent scouts).
