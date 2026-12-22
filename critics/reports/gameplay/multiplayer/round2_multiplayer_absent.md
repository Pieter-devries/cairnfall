# GAME-007 — `multiplayer_absent` (Round 2 Re-Judge)

- **Critic:** `@critic-multiplayer`
- **Score:** **86 / 100** (**`Δ +59`** vs R1 `27`) — **`A (KILLER)`** / **`PASS`**
- **Axes:** `fun_addiction=17`, `brutality_tension=17`, `mazing_depth=17`, `synergy_wackiness=16`, `multiplayer_replay=19`
- **Evidence:** `phase2_mp_live_qa:cairnfall-versus-ai-1440x900`

## Verified Wins
- `MatchSim` supports 2–4 parallel passes, 7 WMW mercenaries (`Ash-Hound Pack 25s/+3` to `Cairn-Breaker 320s/+52`), 4 AI personalities (`AI_ARCHITECT`, `AI_RUSHER`, `AI_ALCHEMIST`, `AI_BRUTAL`), and `pack_roster()` (`3 + n * 13`).
- Zero-dependency RFC-6455 `/ws` room server (`scripts/multiplayer-server.mjs`) verified live with room `RYS8M8`, Human #2 sync, and `match_started`.
- Live AI pass peeking confirmed in `cairnfall-versus-ai-1440x900.png` (`YOU | +3s`, `AI Architect | VIEW`, `+4s` Shard popups).

## Remaining Gaps for Round 3 (`S: LEGENDARY`)
1. Raw grey browser-default scrollbars on `#mp-roster` and `#merc-tray` clip `AI Brutal` and `Kiln-Pinion`.
2. `ai_opponent.rs` never invokes `upgrade_tower_branch` or `fuse_towers`.
3. Missing board-level `"Spectating Rival"` pill when peeking, plus hardware-GPU 2-tab WebGL2 soak.
