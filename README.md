# Cairnfall (Planet Caldera 3D Mazing TD)

A mobile-first, desktop-second **3D mazing tower defense game** set on the Northern Rim pass of Planet Caldera, built with:
- **Zero-dependency Rust Simulation Engine (`crates/cairnfall-sim`)** targeting both native `x86_64` and `wasm32-unknown-unknown` with zero-allocation BFS flow-field pathfinding and a flat `Float32Array` snapshot ABI.
- **Declarative Sculta 3D Model Pipeline (`src/art/models/sculta/*.sculta` -> `assets/models/*.glb`)** compiled via upstream `sculta-3d` (when installed) or our built-in zero-dependency pure-Rust compiler **`crates/cairnfall-forge`**.
- **Zero-Dependency WebGL2 Instanced 3D Renderer (`src/art/**`)** loading all 28 compiled `.glb` binary models natively.

## Quick Start

```bash
# 1. Compile all 28 declarative .sculta 3D scripts into assets/models/*.glb
npm run build:models

# 2. (Optional) Compile Rust simulation kernel to dist/cairnfall_sim.wasm
#    Requires wasm32-unknown-unknown target (Arch: sudo pacman -S rust-wasm | rustup: rustup target add wasm32-unknown-unknown)
npm run build:wasm

# 3. Run full hierarchy, Rust, and JS verification suite
npm run check

# 4. Run native Rust performance benchmark & 20-build 32-wave gauntlet
npm run bench:rust
cargo run --release -p cairnfall-sim --bin gauntlet

# 5. Inspect 14 pluggable gameplay modules, Versus AI/Online, & independent Critics
# Open "Mods" for Systems Lab (default 0 = vanilla parity) and "Versus" for AI or /ws rooms.
# See docs/gdd/MODULES_10.md, docs/gdd/MULTIPLAYER_AND_WACKY.md, critics/RANKINGS.md, and critics/GAMEPLAY_RANKINGS.md.
npm run critics:verify
npm run critics:game:verify

# 6. Launch local HTTP + WebSocket (/ws) server
npm start
# Open http://127.0.0.1:4173
```

## Using Upstream Sculta CLI
To compile `src/art/models/sculta/*.sculta` with upstream [wrong-nebula/sculta](https://github.com/wrong-nebula/sculta) (full CSG booleans, edge bevels, 4-view previews):
```bash
npm i -g sculta-3d   # or: cargo install sculta
npm run build:models:sculta
```
