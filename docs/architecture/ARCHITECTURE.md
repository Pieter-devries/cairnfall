# Cairnfall - Architecture & Contracts

Owned by `@doc-arch`.

## 1. Pure-Rust Simulation Engine (`crates/cairnfall-sim`)
- **Zero external crates:** compiles natively (`x86_64`) and targets `wasm32-unknown-unknown` directly via `scripts/build-wasm.sh`.
- **Zero-allocation BFS Flow-Field:** Fixed `[u16; 176]` distance & ring-queue arrays compute full 11x16 flow fields in ~0.66 µs/recompute on native Rust (>1.5M/sec).
- **Flat C-ABI Linear-Memory Snapshot:** `sim_pack_snapshot()` writes a contiguous `f32` buffer (`16`-float header + `176` tiles + left/right path traces + towers + creeps + projectiles + VFX) read directly by JS with zero JSON serialization or GC churn.
- **Runtime Bridge (`src/code/engine/sim-bridge.js`):** Automatically instantiates `dist/cairnfall_sim.wasm` if present, or falls back transparently to a byte-compatible JS mirror (`sim-fallback.js`) so the game runs immediately even before `rust-wasm` is installed.

## 2. Sculta 3D Asset Pipeline (`src/art/models/sculta/*.sculta` -> `assets/models/*.glb`)
- All 28 3D models (8 works, 16 enemies, 4 Northern Rim props) are authored as declarative **Sculta-Pipe** scripts under `src/art/models/sculta/`.
- **`npm run build:models`** compiles every `.sculta` script to binary glTF 2.0 (`.glb`):
  - Uses upstream **`sculta` CLI** (`sculta eval <file> --scene --strict --out <glb>`) when installed (`npm i -g sculta-3d` or `cargo install sculta`).
  - Falls back offline to our built-in zero-dependency Rust compiler **`crates/cairnfall-forge`**, which parses the Sculta-Pipe subset, converts Z-up to Y-up, computes bounding boxes/normals, and emits validated glTF 2.0 `.glb` binaries.

## 3. Zero-Dependency WebGL2 Instanced 3D Renderer (`src/art/**`)
- `src/art/models/glb-loader.js` parses binary `.glb` files natively (zero Three.js/npm dependencies) and merges multi-part Sculta meshes into single interleaved VAOs (`POSITION`, `NORMAL`, vertex `COLOR`, `METALLIC/ROUGHNESS`).
- `src/art/renderer.js` (`CairnfallRenderer`) batches all works, enemies, pines, and props via `gl.drawElementsInstanced`, rendering the 3D Northern Rim arena in ~20 draw calls at 60 FPS on mobile GPUs.
- Exact camera ray-to-ground (`y = 0`) intersection powers touch/mouse grid picking; Canvas2D fallback activates automatically if WebGL2 is unavailable.
