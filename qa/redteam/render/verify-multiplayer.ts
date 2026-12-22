#!/usr/bin/env node
/**
 * Cairnfall Phase 3 Live Verification:
 *  - Art R3 Re-Judge (crimson-amber North Flues, organic grout, canyon mist, clamped range ring, smaller mobile HP bars)
 *  - Lore-clean start modal + weathered-brass #heat-slider + 14-module Systems Lab
 *  - Live Wacky T3 Branch Evolutions + Chimera Fusion (Scald-Boiler) + Anomaly badge
 *  - Versus AI (2 AI rivals, live #mp-roster, #merc-tray Ash-Hound send, Peek AI 3D maze)
 *  - Real 2-Tab Human-vs-Human Online WebSocket Room (/ws)
 *  - Mobile 390x844 single-line header with Mods + Versus + Order + real touch two-tap
 *
 * Owned by @qa-verifier (qa/redteam/render/**).
 */

import fs from 'node:fs';
import path from 'node:path';

interface CliArgs {
  url: string;
  cdpPort: number;
  outDir: string;
}

interface CdpMessage {
  id?: number;
  method?: string;
  params?: Record<string, unknown>;
  error?: { message: string };
  result?: Record<string, unknown>;
}

interface PendingEntry {
  resolve: (value: Record<string, unknown>) => void;
  reject: (err: Error) => void;
  method: string;
  timer?: ReturnType<typeof setTimeout>;
}

type CdpListener = (params: Record<string, unknown>) => void;

interface VpListeners {
  r: Array<CdpListener | null>;
  c: Array<CdpListener | null>;
  e: Array<CdpListener | null>;
  l: Array<CdpListener | null>;
}

interface HudState {
  goldText: string;
  goldNum: number;
  lives: string | undefined;
  wave: string | undefined;
  path: number;
  runtimeBadge: string | undefined;
  modelsBadge: string | undefined;
  confirmVisible: boolean;
  inspectorVisible: boolean;
  inspTitle: string | null;
  branchesVisible: boolean;
  branch1Text: string | null;
  branch2Text: string | null;
  fuseVisible: boolean;
  fuseText: string | null;
  branchBadge: string | null;
  chimeraBadge: string | null;
  anomalyBadge: string | null;
  siphonVisible: boolean;
  siphonDisabled: boolean;
  rosterVisible: boolean;
  rosterText: string | null;
  mercTrayVisible: boolean;
  mercCount: number;
  mercTarget: string | null;
}

interface StackRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface PlacementResult {
  ok: boolean;
  x?: number;
  y?: number;
  goldBefore: number;
  goldAfter?: number;
}

function parseArgs(argv: string[]): CliArgs {
  let url = 'http://127.0.0.1:4173';
  let cdpPort = NaN;
  let outDir = '';
  for (let i = 2; i < argv.length; i += 1) {
    const k = argv[i];
    if (k === '--url') url = argv[++i] ?? url;
    else if (k === '--cdp-port') cdpPort = Number(argv[++i]);
    else if (k === '--out-dir') outDir = argv[++i] ?? '';
  }
  if (!cdpPort || !Number.isFinite(cdpPort)) throw new Error('Missing --cdp-port');
  if (!outDir) throw new Error('Missing --out-dir');
  return { url, cdpPort, outDir };
}

class CdpClient {
  ws: WebSocket;
  nextId: number;
  pending: Map<number, PendingEntry>;
  listeners: Map<string, CdpListener[]>;
  _vp: VpListeners;

  constructor(wsUrl: string) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this._vp = { r: [], c: [], e: [], l: [] };
  }

  async open(): Promise<void> {
    if (this.ws.readyState === WebSocket.OPEN) return;
    await new Promise<void>((resolve, reject) => {
      this.ws.addEventListener('open', () => resolve(), { once: true });
      this.ws.addEventListener('error', (err) => reject(new Error(`WS error: ${err.type}`)), { once: true });
    });
    this.ws.addEventListener('message', (event: MessageEvent) => {
      const msg = JSON.parse(String(event.data)) as CdpMessage;
      if (msg.id) {
        const entry = this.pending.get(msg.id);
        if (!entry) return;
        this.pending.delete(msg.id);
        if (entry.timer) clearTimeout(entry.timer);
        if (msg.error) entry.reject(new Error(`${entry.method}: ${msg.error.message}`));
        else entry.resolve(msg.result ?? {});
      } else if (msg.method) {
        const fns = this.listeners.get(msg.method);
        if (fns) for (const fn of fns) fn(msg.params ?? {});
      }
    });
  }

  on(method: string, fn: CdpListener): void {
    let list = this.listeners.get(method);
    if (!list) {
      list = [];
      this.listeners.set(method, list);
    }
    list.push(fn);
  }

  send(method: string, params: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, method });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval<T = unknown>(expression: string): Promise<T> {
    const res = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    const exc = res.exceptionDetails as { text?: string } | undefined;
    if (exc) {
      throw new Error(`JS eval error: ${exc.text ?? JSON.stringify(exc)}`);
    }
    return (res.result as { value?: T } | undefined)?.value as T;
  }

  close(): void {
    this.ws.close();
  }
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
async function waitFrames(cdp: CdpClient, n = 4): Promise<void> {
  await cdp.eval(`new Promise(r => { let c=${n}; const f=()=>(--c<=0?r(true):requestAnimationFrame(f)); requestAnimationFrame(f); })`);
}
async function mouseClick(cdp: CdpClient, x: number, y: number, button = 'left'): Promise<void> {
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
  await sleep(35);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button, clickCount: 1 });
  await sleep(35);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button, clickCount: 1 });
  await sleep(75);
}
async function touchTap(cdp: CdpClient, x: number, y: number): Promise<void> {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 }] });
  await sleep(55);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(110);
}
async function rightDrag(cdp: CdpClient, x1: number, y1: number, x2: number, y2: number, steps = 10): Promise<void> {
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x1, y: y1, button: 'none' });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x1, y: y1, button: 'right', buttons: 2, clickCount: 1 });
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t, button: 'right', buttons: 2 });
    await sleep(22);
  }
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x2, y: y2, button: 'right', buttons: 0, clickCount: 1 });
  await sleep(70);
}
async function saveShot(cdp: CdpClient, outDir: string, file: string): Promise<string> {
  const shot = (await cdp.send('Page.captureScreenshot', { format: 'png' })) as { data: string };
  const p = path.join(outDir, file);
  fs.writeFileSync(p, Buffer.from(shot.data, 'base64'));
  return p;
}
async function getStackRect(cdp: CdpClient): Promise<StackRect> {
  return cdp.eval<StackRect>(`(() => { const r = document.querySelector('#canvas-stack').getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; })()`);
}
async function clickOrder(cdp: CdpClient, name: string): Promise<unknown> {
  return cdp.eval(`(() => { const c = Array.from(document.querySelectorAll('#faction-grid .faction-card')).find(e => e.textContent.toLowerCase().includes(${JSON.stringify(name.toLowerCase())})); if (!c) return false; c.click(); return c.querySelector('strong')?.textContent.trim(); })()`);
}
async function selectTowerByKey(cdp: CdpClient, hotkey: number): Promise<void> {
  await cdp.eval(`(() => { const b = Array.from(document.querySelectorAll('#tower-dock .dock-btn')).find(e => e.querySelector('.dock-key')?.textContent.trim() === ${JSON.stringify(String(hotkey))}); if (b) b.click(); })()`);
  await sleep(45);
}
async function readHud(cdp: CdpClient): Promise<HudState> {
  return cdp.eval<HudState>(`(() => {
    const q = (s) => document.querySelector(s);
    const vis = (e) => Boolean(e && !e.hidden);
    const goldText = q('#hud-gold')?.textContent.trim() || '';
    return {
      goldText,
      goldNum: parseInt(goldText, 10),
      lives: q('#hud-lives')?.textContent.trim(),
      wave: q('#hud-wave')?.textContent.trim(),
      path: parseInt(q('#hud-path')?.textContent.trim() || '0', 10),
      runtimeBadge: q('#hud-runtime')?.textContent.trim(),
      modelsBadge: q('#hud-models')?.textContent.trim(),
      confirmVisible: vis(q('#confirm-bar')),
      inspectorVisible: vis(q('#tower-inspector')),
      inspTitle: q('#insp-title')?.textContent.trim() || null,
      branchesVisible: vis(q('#insp-branches')),
      branch1Text: q('#btn-branch-1')?.textContent.replace(/\\s+/g, ' ').trim() || null,
      branch2Text: q('#btn-branch-2')?.textContent.replace(/\\s+/g, ' ').trim() || null,
      fuseVisible: vis(q('#btn-fuse')),
      fuseText: q('#btn-fuse')?.textContent.replace(/\\s+/g, ' ').trim() || null,
      branchBadge: vis(q('#insp-branch')) ? q('#insp-branch')?.textContent.trim() : null,
      chimeraBadge: vis(q('#insp-chimera')) ? q('#insp-chimera')?.textContent.trim() : null,
      anomalyBadge: vis(q('#insp-anomaly')) ? q('#insp-anomaly')?.textContent.trim() : null,
      siphonVisible: vis(q('#btn-siphon')),
      siphonDisabled: Boolean(q('#btn-siphon')?.disabled),
      rosterVisible: vis(q('#mp-roster')),
      rosterText: q('#mp-roster')?.textContent.replace(/\\s+/g, ' ').trim() || null,
      mercTrayVisible: vis(q('#merc-tray')),
      mercCount: document.querySelectorAll('#merc-buttons button').length,
      mercTarget: q('#merc-target-label')?.textContent.trim() || null,
    };
  })()`);
}
async function tryPlaceTowerMouse(cdp: CdpClient, hotkey: number, pts: Array<[number, number]>): Promise<PlacementResult> {
  await selectTowerByKey(cdp, hotkey);
  const stack = await getStackRect(cdp);
  const before = await readHud(cdp);
  for (const [nx, ny] of pts) {
    const x = Math.round(stack.left + stack.width * nx);
    const y = Math.round(stack.top + stack.height * ny);
    await mouseClick(cdp, x, y, 'left');
    await waitFrames(cdp, 2);
    const after = await readHud(cdp);
    if (after.goldNum < before.goldNum) return { ok: true, x, y, goldBefore: before.goldNum, goldAfter: after.goldNum };
  }
  return { ok: false, goldBefore: before.goldNum };
}
async function captureMetrics(cdp: CdpClient): Promise<unknown> {
  return cdp.eval(`(() => {
    const dpr = window.devicePixelRatio || 1;
    const stack = document.querySelector('#canvas-stack');
    const gl = document.querySelector('#gl-canvas');
    const hud = document.querySelector('#hud-canvas');
    const header = document.querySelector('.top-hud');
    const actions = document.querySelector('.hud-actions');
    const glRect = gl.getBoundingClientRect();
    const glCtx = gl.getContext('webgl2') || gl.getContext('webgl');
    const expectedW = Math.round(stack.clientWidth * dpr);
    const expectedH = Math.round(stack.clientHeight * dpr);
    const glAspect = gl.height > 0 ? gl.width / gl.height : 0;
    const cssAspect = glRect.height > 0 ? glRect.width / glRect.height : 0;
    const items = Array.from(actions.querySelectorAll('.badge, .hud-btn')).map(el => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const rects = Array.from(range.getClientRects()).filter(r => r.width > 0.5 && r.height > 0.5);
      const tops = [];
      for (const r of rects) if (!tops.some(t => Math.abs(t - r.top) < 3)) tops.push(r.top);
      const er = el.getBoundingClientRect();
      return { text: el.textContent.trim(), wrapped: tops.length > 1, lineCount: tops.length, h: Number(er.height.toFixed(1)), top: Number(er.top.toFixed(1)), right: Number(er.right.toFixed(1)) };
    });
    return {
      dpr,
      stackClient: { w: stack.clientWidth, h: stack.clientHeight },
      glBacking: { w: gl.width, h: gl.height },
      hudBacking: { w: hud.width, h: hud.height },
      expectedBacking: { w: expectedW, h: expectedH },
      glWidthDiffPx: gl.width - expectedW,
      glHeightDiffPx: gl.height - expectedH,
      aspectDiff: Number(Math.abs(glAspect - cssAspect).toFixed(6)),
      glError: glCtx ? glCtx.getError() : -1,
      headerH: Number(header.getBoundingClientRect().height.toFixed(1)),
      headerOverflowX: header.scrollWidth > header.clientWidth + 1,
      actionsOverflowX: actions.scrollWidth > actions.clientWidth + 1,
      scrollOverflowX: document.documentElement.scrollWidth > window.innerWidth,
      scrollOverflowY: document.documentElement.scrollHeight > window.innerHeight,
      headerItems: items,
    };
  })()`);
}
function attachLogs(cdp: CdpClient): { bag: Record<string, unknown[]>; detach: () => void } {
  const httpErrors: unknown[] = [];
  const consoleErrors: string[] = [];
  const pageExceptions: string[] = [];
  const logErrors: unknown[] = [];
  const favicon: number[] = [];
  const bag = { httpErrors, consoleErrors, pageExceptions, logErrors, favicon };

  const onResp: CdpListener = (p) => {
    const r = (p.response as Record<string, unknown> | undefined) ?? {};
    const respUrl = typeof r.url === 'string' ? r.url : '';
    const status = typeof r.status === 'number' ? r.status : 0;
    if (respUrl.includes('favicon')) favicon.push(status);
    if (status >= 400) httpErrors.push({ url: respUrl, status });
  };
  const onCon: CdpListener = (p) => {
    if (p.type === 'error') {
      const args = (p.args as Array<{ value?: unknown; description?: string; type?: string }> | undefined) ?? [];
      consoleErrors.push(args.map((a) => String(a.value ?? a.description ?? a.type ?? '')).join(' '));
    }
  };
  const onExc: CdpListener = (p) => {
    const details = p.exceptionDetails as { exception?: { description?: string }; text?: string } | undefined;
    pageExceptions.push(details?.exception?.description ?? details?.text ?? 'exception');
  };
  const onLog: CdpListener = (p) => {
    const entry = p.entry as { level?: string; source?: string; text?: string } | undefined;
    if (entry?.level === 'error') logErrors.push({ source: entry.source, text: entry.text });
  };
  const ids = {
    r: cdp._vp.r.push(onResp) - 1,
    c: cdp._vp.c.push(onCon) - 1,
    e: cdp._vp.e.push(onExc) - 1,
    l: cdp._vp.l.push(onLog) - 1,
  };
  return {
    bag,
    detach: () => {
      cdp._vp.r[ids.r] = null;
      cdp._vp.c[ids.c] = null;
      cdp._vp.e[ids.e] = null;
      cdp._vp.l[ids.l] = null;
    },
  };
}
async function openCdp(wsUrl: string, enablePageDomains = true): Promise<CdpClient> {
  const cdp = new CdpClient(wsUrl);
  await cdp.open();
  cdp.on('Network.responseReceived', (p) => cdp._vp.r.forEach((f) => f?.(p)));
  cdp.on('Runtime.consoleAPICalled', (p) => cdp._vp.c.forEach((f) => f?.(p)));
  cdp.on('Runtime.exceptionThrown', (p) => cdp._vp.e.forEach((f) => f?.(p)));
  cdp.on('Log.entryAdded', (p) => cdp._vp.l.forEach((f) => f?.(p)));
  if (enablePageDomains) {
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');
    await cdp.send('Log.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  }
  return cdp;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv);
  fs.mkdirSync(args.outDir, { recursive: true });
  const browserTargets = (await (await fetch(`http://127.0.0.1:${args.cdpPort}/json/list`)).json()) as Array<{
    id?: string;
    type?: string;
    webSocketDebuggerUrl?: string;
  }>;
  const pageTarget = browserTargets.find((t) => t.type === 'page') ?? browserTargets[0];
  if (!pageTarget?.webSocketDebuggerUrl) throw new Error('No page target found');
  const verInfo = (await (await fetch(`http://127.0.0.1:${args.cdpPort}/json/version`)).json()) as {
    webSocketDebuggerUrl: string;
  };
  const browserCdp = await openCdp(verInfo.webSocketDebuggerUrl, false);
  const cdp = await openCdp(pageTarget.webSocketDebuggerUrl);

  const runs: Record<string, unknown> = {};
  const report = { timestamp: new Date().toISOString(), runs };

  // 1. Desktop 1440x900: Lore-Clean Modal + 14-Mod Brass Slider + Art R3 Arena & Closeup
  {
    const { bag, detach } = attachLogs(cdp);
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Page.navigate', { url: args.url });
    await sleep(1200);
    await waitFrames(cdp, 6);

    const modalCheck = await cdp.eval(`(() => {
      const sub = document.querySelector('#modal-backdrop .modal-sub')?.textContent.replace(/\\s+/g, ' ').trim() || '';
      const b = document.querySelector('.banner-img');
      return {
        subtitle: sub,
        hasTechJargon: /rust|wasm|sculta/i.test(sub),
        bannerOk: Boolean(b && b.complete && b.naturalWidth > 0),
      };
    })()`);
    const modalShot = await saveShot(cdp, args.outDir, 'cairnfall-modal-r3-1440x900.png');
    const faviconFetch = await cdp.eval(`fetch('/favicon.ico').then(r => r.status).catch(e => String(e))`);

    await clickOrder(cdp, 'Arc-Saints');
    await sleep(700);
    await waitFrames(cdp, 6);
    const metrics = await captureMetrics(cdp);

    await tryPlaceTowerMouse(cdp, 1, [[0.45, 0.36], [0.46, 0.34]]);
    await tryPlaceTowerMouse(cdp, 2, [[0.55, 0.36], [0.54, 0.34]]);
    await tryPlaceTowerMouse(cdp, 3, [[0.50, 0.43], [0.50, 0.41]]);
    await tryPlaceTowerMouse(cdp, 5, [[0.44, 0.49], [0.46, 0.49]]);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1435, y: 890, button: 'none' });
    await cdp.eval(`document.querySelector('#btn-wave').click();`);
    await sleep(3200);
    await waitFrames(cdp, 8);
    const arenaHud = await readHud(cdp);
    const arenaShot = await saveShot(cdp, args.outDir, 'cairnfall-arena-r3-1440x900.png');

    const stack = await getStackRect(cdp);
    const cx = Math.round(stack.left + stack.width * 0.50);
    const cy = Math.round(stack.top + stack.height * 0.44);
    for (let i = 0; i < 6; i += 1) {
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: cx, y: cy, deltaX: 0, deltaY: -120 });
      await sleep(22);
    }
    await rightDrag(cdp, cx, cy, cx - 105, cy + 70, 10);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1435, y: 890, button: 'none' });
    await sleep(350);
    await waitFrames(cdp, 8);
    const closeupShot = await saveShot(cdp, args.outDir, 'cairnfall-closeup-r3-1440x900.png');

    detach();
    runs.art_r3_1440 = { modalCheck, faviconFetch, metrics, arenaHud, logs: bag, screenshots: { modal: modalShot, arena: arenaShot, closeup: closeupShot } };
  }

  // 2. Desktop 1440x900: 14-Module Systems Lab + Wacky Branch & Chimera Fusion
  {
    const { bag, detach } = attachLogs(cdp);
    await cdp.send('Page.navigate', { url: args.url });
    await sleep(1100);
    await waitFrames(cdp, 6);
    await clickOrder(cdp, 'Arc-Saints');
    await sleep(600);
    await waitFrames(cdp, 4);

    await cdp.eval(`document.querySelector('#btn-mods').click();`);
    await sleep(200);
    await cdp.eval(`document.querySelector('#btn-mods-all').click();`);
    await sleep(200);
    await waitFrames(cdp, 4);
    const modsCheck = await cdp.eval(`(() => {
      const s = document.querySelector('#heat-slider');
      const cs = getComputedStyle(s);
      return {
        moduleCount: document.querySelectorAll('#mods-list input[type="checkbox"]').length,
        checkedCount: document.querySelectorAll('#mods-list input[type="checkbox"]:checked').length,
        allBtnText: document.querySelector('#btn-mods-all')?.textContent.trim(),
        sliderAppearance: cs.appearance || cs.webkitAppearance,
        sliderBg: cs.backgroundColor,
      };
    })()`);
    const modsShot = await saveShot(cdp, args.outDir, 'cairnfall-mods-r3-1440x900.png');
    await cdp.eval(`document.querySelector('#btn-close-mods').click();`);
    await sleep(150);

    const pBrine = await tryPlaceTowerMouse(cdp, 2, [[0.50, 0.42]]);
    const pBombard = await tryPlaceTowerMouse(cdp, 3, [[0.545, 0.42], [0.555, 0.42], [0.50, 0.47]]);

    let brineUpgraded = false;
    let inspBeforeFuse: HudState | null = null;
    if (pBrine.ok && pBrine.x !== undefined && pBrine.y !== undefined) {
      await mouseClick(cdp, pBrine.x, pBrine.y, 'left');
      await waitFrames(cdp, 3);
      const before = await readHud(cdp);
      if (before.inspectorVisible) {
        await cdp.eval(`document.querySelector('#btn-upgrade').click();`);
        await waitFrames(cdp, 3);
        const after = await readHud(cdp);
        brineUpgraded = after.goldNum < before.goldNum;
        inspBeforeFuse = after;
      }
    }

    await cdp.eval(`(() => { const sb = document.querySelector('#btn-speed'); sb.click(); sb.click(); document.querySelector('#btn-wave').click(); })()`);
    let bombardUpgraded = false;
    for (let i = 0; i < 45; i += 1) {
      await sleep(300);
      const h = await readHud(cdp);
      if (h.goldNum >= 65 && pBombard.ok && pBombard.x !== undefined && pBombard.y !== undefined) {
        await mouseClick(cdp, pBombard.x, pBombard.y, 'left');
        await waitFrames(cdp, 3);
        const hb = await readHud(cdp);
        const upgradeText = await cdp.eval<string>(`document.querySelector('#btn-upgrade')?.textContent || ''`);
        if (hb.inspectorVisible && /Upgrade/i.test(upgradeText)) {
          await cdp.eval(`document.querySelector('#btn-upgrade').click();`);
          await waitFrames(cdp, 3);
          const ha = await readHud(cdp);
          bombardUpgraded = ha.goldNum < hb.goldNum;
          break;
        }
      }
      await cdp.eval(`(() => { const bw = document.querySelector('#btn-wave'); if (bw && /Send W|Start Wave/i.test(bw.textContent)) bw.click(); })()`);
    }

    let wackyInsp: HudState | null = null;
    let fusedResult: HudState | null = null;
    if (pBrine.ok && pBrine.x !== undefined && pBrine.y !== undefined) {
      await mouseClick(cdp, pBrine.x, pBrine.y, 'left');
      await waitFrames(cdp, 4);
      wackyInsp = await readHud(cdp);
    }
    const wackyShot = await saveShot(cdp, args.outDir, 'cairnfall-wacky-fusion-1440x900.png');
    if (wackyInsp?.fuseVisible) {
      await cdp.eval(`document.querySelector('#btn-fuse').click();`);
      await waitFrames(cdp, 4);
      fusedResult = await readHud(cdp);
    } else if (wackyInsp?.branchesVisible) {
      await cdp.eval(`document.querySelector('#btn-branch-1').click();`);
      await waitFrames(cdp, 4);
      fusedResult = await readHud(cdp);
    }

    detach();
    runs.wacky_1440 = { modsCheck, pBrine, pBombard, brineUpgraded, inspBeforeFuse, bombardUpgraded, wackyInsp, fusedResult, logs: bag, screenshots: { mods: modsShot, wacky: wackyShot } };
  }

  // 3. Desktop 1440x900: Versus AI
  {
    const { bag, detach } = attachLogs(cdp);
    await cdp.send('Page.navigate', { url: args.url });
    await sleep(1100);
    await waitFrames(cdp, 6);
    await clickOrder(cdp, 'Arc-Saints');
    await sleep(500);

    await cdp.eval(`document.querySelector('#btn-versus').click();`);
    await sleep(200);
    await cdp.eval(`document.querySelector('#btn-vs-2ai').click();`);
    await sleep(150);
    await cdp.eval(`document.querySelector('#btn-vs-start-ai').click();`);
    await sleep(500);
    await waitFrames(cdp, 5);

    const vsStartHud = await readHud(cdp);
    const mercSent = await cdp.eval(`(() => {
      const b = document.querySelector('#merc-buttons button');
      if (!b) return null;
      const txt = b.textContent.replace(/\\s+/g, ' ').trim();
      b.click();
      return txt;
    })()`);
    await sleep(250);
    await waitFrames(cdp, 4);
    const afterMercHud = await readHud(cdp);

    await cdp.eval(`(() => { const sb = document.querySelector('#btn-speed'); sb.click(); sb.click(); document.querySelector('#btn-wave').click(); })()`);
    await sleep(3200);
    await waitFrames(cdp, 6);

    const peeked = await cdp.eval(`(() => {
      const btns = Array.from(document.querySelectorAll('#mp-roster button'));
      const b = btns.find(el => /Peek/i.test(el.textContent) && el.closest('[data-player-id]')?.dataset.playerId !== '0') || btns[1] || btns[0];
      if (!b) return null;
      b.click();
      return btns.map(x => x.textContent.trim());
    })()`);
    await sleep(400);
    await waitFrames(cdp, 8);
    const afterPeekHud = await readHud(cdp);
    const vsShot = await saveShot(cdp, args.outDir, 'cairnfall-versus-ai-1440x900.png');

    detach();
    runs.versus_ai_1440 = { vsStartHud, mercSent, afterMercHud, peeked, afterPeekHud, logs: bag, screenshots: { versusAi: vsShot } };
  }

  // 4. Real 2-Tab Human-vs-Human Online WebSocket Room (/ws)
  {
    const createdTarget = (await browserCdp.send('Target.createTarget', { url: 'about:blank' })) as { targetId: string };
    const t2Targets = (await (await fetch(`http://127.0.0.1:${args.cdpPort}/json/list`)).json()) as Array<{
      id?: string;
      webSocketDebuggerUrl?: string;
    }>;
    const tab2Target = t2Targets.find((t) => t.id === createdTarget.targetId);
    if (!tab2Target?.webSocketDebuggerUrl) throw new Error('Tab 2 target missing WS URL');
    const cdp2 = await openCdp(tab2Target.webSocketDebuggerUrl);

    await cdp.send('Page.navigate', { url: args.url });
    await cdp2.send('Page.navigate', { url: args.url });
    await sleep(1100);
    await clickOrder(cdp, 'Arc-Saints');
    await clickOrder(cdp2, 'Drowned Oath');
    await sleep(400);

    await cdp.eval(`document.querySelector('#btn-versus').click(); document.querySelector('#btn-vs-tab-online').click();`);
    await sleep(150);
    await cdp.eval(`document.querySelector('#btn-vs-create').click();`);
    await sleep(500);
    const roomInfo1 = await cdp.eval<{ status?: string; inputVal?: string; players: string[] }>(`(() => ({
      status: document.querySelector('#vs-room-status')?.textContent.trim(),
      inputVal: document.querySelector('#vs-room-input')?.value,
      players: Array.from(document.querySelectorAll('#vs-lobby-players .vs-lobby-row, #vs-lobby-players > div')).map(e => e.textContent.replace(/\\s+/g, ' ').trim()),
    }))()`);
    const codeMatch = `${roomInfo1.inputVal ?? ''} ${roomInfo1.status ?? ''}`.match(/\b([A-Z0-9]{4,8})\b/g);
    const roomCode = roomInfo1.inputVal && roomInfo1.inputVal.length >= 4
      ? roomInfo1.inputVal
      : (codeMatch ?? []).find((c) => !/ROOM|CODE|JOIN|WAIT|HOST|OPEN|READY|LIVE/i.test(c)) ?? '';

    await cdp2.eval(`document.querySelector('#btn-versus').click(); document.querySelector('#btn-vs-tab-online').click();`);
    await sleep(150);
    await cdp2.eval(`(() => { const inp = document.querySelector('#vs-room-input'); inp.value = ${JSON.stringify(roomCode)}; inp.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('#btn-vs-join').click(); })()`);
    await sleep(600);

    const lobby1 = await cdp.eval(`({ status: document.querySelector('#vs-room-status')?.textContent.trim(), count: document.querySelectorAll('#vs-lobby-players > *').length, startDisabled: document.querySelector('#btn-vs-online-start')?.disabled })`);
    const lobby2 = await cdp2.eval(`({ status: document.querySelector('#vs-room-status')?.textContent.trim(), count: document.querySelectorAll('#vs-lobby-players > *').length })`);

    await cdp.eval(`document.querySelector('#btn-vs-online-start').click();`);
    await sleep(600);
    await waitFrames(cdp, 5);
    await waitFrames(cdp2, 5);
    const started1 = await readHud(cdp);
    const started2 = await readHud(cdp);

    cdp2.close();
    await browserCdp.send('Target.closeTarget', { targetId: createdTarget.targetId });

    runs.online_2tab_ws = { roomCode, roomInfo1, lobby1, lobby2, tab1InMatch: started1.rosterVisible, tab2InMatch: started2.rosterVisible, tab1Mercs: started1.mercCount, tab2Mercs: started2.mercCount };
  }

  // 5. Mobile 390x844 (DPR 2)
  {
    const { bag, detach } = attachLogs(cdp);
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await cdp.send('Page.navigate', { url: args.url });
    await sleep(1100);
    await waitFrames(cdp, 6);
    await clickOrder(cdp, 'Black-Glass');
    await sleep(700);
    await waitFrames(cdp, 6);
    const metrics = await captureMetrics(cdp);

    const stack = await getStackRect(cdp);
    const addTouch = async (k: number, nx: number, ny: number): Promise<void> => {
      await selectTowerByKey(cdp, k);
      await touchTap(cdp, Math.round(stack.left + stack.width * nx), Math.round(stack.top + stack.height * ny));
      await waitFrames(cdp, 2);
      await cdp.eval(`if (!document.querySelector('#confirm-bar').hidden) document.querySelector('#btn-confirm-place').click();`);
      await waitFrames(cdp, 2);
    };
    await addTouch(5, 0.50, 0.44);
    await addTouch(1, 0.40, 0.39);
    await addTouch(2, 0.60, 0.39);
    await cdp.eval(`document.querySelector('#btn-wave').click();`);
    await sleep(3200);
    await waitFrames(cdp, 8);
    const mobileHud = await readHud(cdp);
    const mobileShot = await saveShot(cdp, args.outDir, 'cairnfall-mobile-r3-390x844.png');

    detach();
    runs.mobile_r3_390 = { metrics, mobileHud, logs: bag, screenshots: { mobile: mobileShot } };
  }

  cdp.close();
  browserCdp.close();
  const reportPath = path.join(args.outDir, 'cairnfall-r3-mp-report.json');
  fs.writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify({ reportPath, report }, null, 2));
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
