/**
 * Cairnfall | Composition Root (Strict Erasable TypeScript).
 * Wires Rust/WASM SimBridge, Three.js WebGL2 PBR Renderer, and Mobile-First UI Controller.
 * Owned by @coding-manager.
 */

import { CairnfallRenderer } from './art/renderer.ts';
import { SimBridge } from './code/engine/sim-bridge.ts';
import { GameUIController } from './code/ui/controller.ts';

const FIXED_DT = 1 / 60;

function boot(): void {
  const glCanvas = document.getElementById('gl-canvas') as HTMLCanvasElement | null;
  const hudCanvas = document.getElementById('hud-canvas') as HTMLCanvasElement | null;
  const stack = document.getElementById('canvas-stack') as HTMLElement | null;
  if (!glCanvas || !hudCanvas || !stack) {
    console.error('Cairnfall boot failed: missing canvas stack elements.');
    return;
  }

  const sim = new SimBridge();
  const renderer = new CairnfallRenderer(glCanvas, hudCanvas);

  let speedMult = 1;
  const ui = new GameUIController(sim, renderer, {
    onSpeedChange: (spd: number) => {
      speedMult = spd;
    },
  });

  let lastW = 0;
  let lastH = 0;
  let lastDpr = 0;
  const handleResize = (): void => {
    const w = stack.clientWidth;
    const h = stack.clientHeight;
    if (w <= 0 || h <= 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w === lastW && h === lastH && dpr === lastDpr) return;
    lastW = w;
    lastH = h;
    lastDpr = dpr;
    renderer.resize(w, h, dpr);
  };

  ui.rebuildTowerDock(0);
  handleResize();
  window.addEventListener('resize', handleResize);
  if (typeof ResizeObserver !== 'undefined') {
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(stack);
  }

  let lastTs = performance.now();
  let accumulator = 0;

  function frame(now: number): void {
    const elapsed = Math.min(0.1, Math.max(0, (now - lastTs) / 1000));
    lastTs = now;
    if (!sim.wasm) {
      handleResize();
      requestAnimationFrame(frame);
      return;
    }
    accumulator += elapsed * speedMult;

    let steps = 0;
    while (accumulator >= FIXED_DT && steps < 8) {
      if (ui.mpActive) {
        sim.mpStep(FIXED_DT);
      } else {
        sim.step(FIXED_DT);
      }
      accumulator -= FIXED_DT;
      steps += 1;
    }

    handleResize();
    const snapshot = ui.getActiveSnapshot(sim);
    if (snapshot) {
      ui.syncHud(snapshot);
      const mods = ui.getModulesSafe();
      renderer.render(snapshot, ui.getRenderUiState(), mods && mods.buf ? { ...mods, buf: mods.buf } : null);
    }
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);

  // Stream Rust WASM kernel and all 28 Sculta GLB models concurrently in the background
  // so first paint, Order selection, and touch input are NEVER blocked on slow networks.
  sim.loadWasm('dist/cairnfall_sim.wasm').catch((err: unknown) => {
    console.warn('WASM load warning:', err);
  });
  renderer.loadModels().catch((err: unknown) => {
    console.warn('3D GLB model load warning:', err);
  });
}

boot();
