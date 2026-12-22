#!/usr/bin/env node
/**
 * Cairnfall Phase 3 Live Verification: Arena v2 Fix + 10-Module Systems Lab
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
  confirmLabel: string | null;
  inspectorVisible: boolean;
  inspTitle: string | null;
  inspModsRowVisible: boolean;
  inspRankVisible: boolean;
  inspRankText: string | null;
  inspFormsVisible: boolean;
  inspFormsText: string | null;
  targetingVisible: boolean;
  targetingText: string | null;
  siphonVisible: boolean;
  siphonDisabled: boolean;
  siphonText: string | null;
  socketsVisible: boolean;
  socket0Text: string | null;
  socket1Text: string | null;
  mutatorVisible: boolean;
  mutatorName: string | null;
  powersVisible: boolean;
  powerLabels: string[];
  wavePreviewVisible: boolean;
  wpMeta: string | null;
  wpName: string | null;
  modsBtnActive: boolean;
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
  norm?: [number, number];
  goldBefore: number;
  goldAfter: number;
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
async function waitForFrames(cdp: CdpClient, count = 4): Promise<void> {
  await cdp.eval(`new Promise((r) => { let n = ${count}; const s = () => (--n <= 0 ? r(true) : requestAnimationFrame(s)); requestAnimationFrame(s); })`);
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
  await sleep(60);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(120);
}
async function rightDrag(cdp: CdpClient, x1: number, y1: number, x2: number, y2: number, steps = 10): Promise<void> {
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x1, y: y1, button: 'none' });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x1, y: y1, button: 'right', buttons: 2, clickCount: 1 });
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x1 + (x2 - x1) * t, y: y1 + (y2 - y1) * t, button: 'right', buttons: 2 });
    await sleep(25);
  }
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x2, y: y2, button: 'right', buttons: 0, clickCount: 1 });
  await sleep(75);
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
async function readHud(cdp: CdpClient): Promise<HudState> {
  return cdp.eval<HudState>(`(() => {
    const q = (s) => document.querySelector(s);
    const goldText = q('#hud-gold')?.textContent.trim() || '';
    const vis = (el) => Boolean(el && !el.hidden);
    return {
      goldText,
      goldNum: parseInt(goldText, 10),
      lives: q('#hud-lives')?.textContent.trim(),
      wave: q('#hud-wave')?.textContent.trim(),
      path: parseInt(q('#hud-path')?.textContent.trim() || '0', 10),
      runtimeBadge: q('#hud-runtime')?.textContent.trim(),
      modelsBadge: q('#hud-models')?.textContent.trim(),
      confirmVisible: vis(q('#confirm-bar')),
      confirmLabel: q('#confirm-label')?.textContent.trim() || null,
      inspectorVisible: vis(q('#tower-inspector')),
      inspTitle: q('#insp-title')?.textContent.trim() || null,
      inspModsRowVisible: vis(q('#insp-mods-row')),
      inspRankVisible: vis(q('#insp-rank')),
      inspRankText: q('#insp-rank')?.textContent.trim() || null,
      inspFormsVisible: vis(q('#insp-forms')),
      inspFormsText: q('#insp-forms')?.textContent.trim() || null,
      targetingVisible: vis(q('#btn-targeting')),
      targetingText: q('#btn-targeting')?.textContent.trim() || null,
      siphonVisible: vis(q('#btn-siphon')),
      siphonDisabled: Boolean(q('#btn-siphon')?.disabled),
      siphonText: q('#btn-siphon')?.textContent.trim() || null,
      socketsVisible: vis(q('#insp-sockets')),
      socket0Text: q('#btn-socket-0')?.textContent.trim() || null,
      socket1Text: q('#btn-socket-1')?.textContent.trim() || null,
      mutatorVisible: vis(q('#mutator-pill')),
      mutatorName: q('#mutator-name')?.textContent.trim() || null,
      powersVisible: vis(q('#powers-bar')),
      powerLabels: Array.from(document.querySelectorAll('#powers-bar button')).map(b => b.textContent.replace(/\\s+/g, ' ').trim()),
      wavePreviewVisible: vis(q('#wave-preview')),
      wpMeta: q('#wp-meta')?.textContent.trim() || null,
      wpName: q('#wp-name')?.textContent.trim() || null,
      modsBtnActive: Boolean(q('#btn-mods')?.classList.contains('is-active')),
    };
  })()`);
}
async function selectTowerByKey(cdp: CdpClient, hotkey: number): Promise<void> {
  await cdp.eval(`(() => { const b = Array.from(document.querySelectorAll('#tower-dock .dock-btn')).find(e => e.querySelector('.dock-key')?.textContent.trim() === ${JSON.stringify(String(hotkey))}); if (b) b.click(); })()`);
  await sleep(50);
}
async function tryPlaceTowerMouse(cdp: CdpClient, hotkey: number, normPoints: Array<[number, number]>): Promise<PlacementResult> {
  await selectTowerByKey(cdp, hotkey);
  const stack = await getStackRect(cdp);
  const before = await readHud(cdp);
  for (const [nx, ny] of normPoints) {
    const x = Math.round(stack.left + stack.width * nx);
    const y = Math.round(stack.top + stack.height * ny);
    await mouseClick(cdp, x, y, 'left');
    await waitForFrames(cdp, 2);
    const after = await readHud(cdp);
    if (after.goldNum < before.goldNum) return { ok: true, x, y, norm: [nx, ny], goldBefore: before.goldNum, goldAfter: after.goldNum };
  }
  return { ok: false, goldBefore: before.goldNum, goldAfter: (await readHud(cdp)).goldNum };
}
async function captureMetrics(cdp: CdpClient): Promise<unknown> {
  return cdp.eval(`(() => {
    const dpr = window.devicePixelRatio || 1;
    const stack = document.querySelector('#canvas-stack');
    const gl = document.querySelector('#gl-canvas');
    const hud = document.querySelector('#hud-canvas');
    const header = document.querySelector('.top-hud');
    const hudActions = document.querySelector('.hud-actions');
    const glRect = gl.getBoundingClientRect();
    const glCtx = gl.getContext('webgl2') || gl.getContext('webgl');
    const checkOneLine = (el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const rects = Array.from(range.getClientRects()).filter(r => r.width > 0.5 && r.height > 0.5);
      const tops = [];
      for (const r of rects) if (!tops.some(t => Math.abs(t - r.top) < 3)) tops.push(r.top);
      return { text: el.textContent.trim(), lineCount: tops.length, wrapped: tops.length > 1, h: Number(el.getBoundingClientRect().height.toFixed(1)) };
    };
    const expectedW = Math.round(stack.clientWidth * dpr);
    const expectedH = Math.round(stack.clientHeight * dpr);
    const glAspect = gl.height > 0 ? gl.width / gl.height : 0;
    const cssAspect = glRect.height > 0 ? glRect.width / glRect.height : 0;
    const dock = document.querySelector('#tower-dock');
    const dockRect = dock.getBoundingClientRect();
    const dockStyle = getComputedStyle(dock);
    const dockInnerW = dockRect.width - parseFloat(dockStyle.paddingLeft || '0') - parseFloat(dockStyle.paddingRight || '0');
    const lastBtn = dock.querySelector('.dock-btn:last-child');
    const actionsItems = Array.from(hudActions.querySelectorAll('.badge, .hud-btn'));
    const actionTops = [];
    for (const el of actionsItems) {
      const t = el.getBoundingClientRect().top;
      if (!actionTops.some(v => Math.abs(v - t) < 6)) actionTops.push(t);
    }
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
      headerHeight: Number(header.getBoundingClientRect().height.toFixed(1)),
      headerOverflowX: header.scrollWidth > header.clientWidth + 1,
      actionsOverflowX: hudActions.scrollWidth > hudActions.clientWidth + 1,
      actionsRowCount: actionTops.length,
      actionsSingleRow: actionTops.length === 1,
      actionsRightEdge: Number(hudActions.getBoundingClientRect().right.toFixed(1)),
      headerClientWidth: header.clientWidth,
      badgesAndBtns: actionsItems.map(checkOneLine),
      lastDockBtnWidthDiff: lastBtn ? Number(Math.abs(lastBtn.getBoundingClientRect().width - dockInnerW).toFixed(2)) : null,
      scrollOverflowX: document.documentElement.scrollWidth > window.innerWidth,
      scrollOverflowY: document.documentElement.scrollHeight > window.innerHeight,
    };
  })()`);
}
function makeListeners(cdp: CdpClient): { bag: Record<string, unknown[]>; detach: () => void } {
  const httpErrors: unknown[] = [];
  const consoleErrors: string[] = [];
  const pageExceptions: string[] = [];
  const logErrors: unknown[] = [];
  const keyAssets: unknown[] = [];
  const faviconResponses: unknown[] = [];
  const bag = { httpErrors, consoleErrors, pageExceptions, logErrors, keyAssets, faviconResponses };

  const onResp: CdpListener = (p) => {
    const r = (p.response as Record<string, unknown> | undefined) ?? {};
    const respUrl = typeof r.url === 'string' ? r.url : '';
    const status = typeof r.status === 'number' ? r.status : 0;
    if (respUrl.includes('favicon')) faviconResponses.push({ url: respUrl, status });
    if (respUrl.includes('cairnfall_sim.wasm') || respUrl.includes('cairnfall_banner.jpg')) {
      keyAssets.push({ url: respUrl, status, mimeType: r.mimeType });
    }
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
async function clickOrder(cdp: CdpClient, name: string): Promise<unknown> {
  return cdp.eval(`(() => { const c = Array.from(document.querySelectorAll('#faction-grid .faction-card')).find(e => e.textContent.toLowerCase().includes(${JSON.stringify(name.toLowerCase())})); if (!c) return false; c.click(); return c.querySelector('strong')?.textContent.trim(); })()`);
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv);
  fs.mkdirSync(args.outDir, { recursive: true });
  const targets = (await (await fetch(`http://127.0.0.1:${args.cdpPort}/json/list`)).json()) as Array<{
    type?: string;
    webSocketDebuggerUrl?: string;
  }>;
  const page = targets.find((t) => t.type === 'page') ?? targets[0];
  if (!page?.webSocketDebuggerUrl) throw new Error('No page target found');
  const cdp = new CdpClient(page.webSocketDebuggerUrl);
  await cdp.open();
  cdp.on('Network.responseReceived', (p) => cdp._vp.r.forEach((f) => f?.(p)));
  cdp.on('Runtime.consoleAPICalled', (p) => cdp._vp.c.forEach((f) => f?.(p)));
  cdp.on('Runtime.exceptionThrown', (p) => cdp._vp.e.forEach((f) => f?.(p)));
  cdp.on('Log.entryAdded', (p) => cdp._vp.l.forEach((f) => f?.(p)));
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Network.enable');
  await cdp.send('Log.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });

  const runs: Record<string, unknown> = {};
  const report = { timestamp: new Date().toISOString(), runs };

  // 1. Desktop 1440x900: Clean Arena v2 Re-Judge (Vanilla 0, Arc-Saints)
  {
    const { bag, detach } = makeListeners(cdp);
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Page.navigate', { url: args.url });
    await sleep(1200);
    await waitForFrames(cdp, 6);

    const faviconFetch = await cdp.eval(`fetch('/favicon.ico').then(r => r.status).catch(e => String(e))`);
    const bannerOk = await cdp.eval(`(() => { const b = document.querySelector('.banner-img'); return Boolean(b && b.complete && b.naturalWidth > 0); })()`);
    await clickOrder(cdp, 'Arc-Saints');
    await sleep(800);
    await waitForFrames(cdp, 6);
    const metrics = await captureMetrics(cdp);

    const placements: PlacementResult[] = [];
    placements.push(await tryPlaceTowerMouse(cdp, 1, [[0.45, 0.36], [0.46, 0.34]]));
    placements.push(await tryPlaceTowerMouse(cdp, 2, [[0.55, 0.36], [0.54, 0.34]]));
    placements.push(await tryPlaceTowerMouse(cdp, 3, [[0.50, 0.43], [0.50, 0.41]]));
    placements.push(await tryPlaceTowerMouse(cdp, 5, [[0.44, 0.49], [0.46, 0.49]]));
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1435, y: 890, button: 'none' });

    await cdp.eval(`document.querySelector('#btn-wave').click();`);
    await sleep(3200);
    await waitForFrames(cdp, 8);
    const combatHud = await readHud(cdp);
    const arenaShot = await saveShot(cdp, args.outDir, 'cairnfall-loop-arena-1440x900.png');

    const stack = await getStackRect(cdp);
    const cx = Math.round(stack.left + stack.width * 0.50);
    const cy = Math.round(stack.top + stack.height * 0.44);
    for (let i = 0; i < 6; i += 1) {
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: cx, y: cy, deltaX: 0, deltaY: -120 });
      await sleep(25);
    }
    await rightDrag(cdp, cx, cy, cx - 105, cy + 70, 10);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1435, y: 890, button: 'none' });
    await sleep(350);
    await waitForFrames(cdp, 8);
    const closeupShot = await saveShot(cdp, args.outDir, 'cairnfall-loop-closeup-1440x900.png');

    detach();
    runs.arena_v2_1440 = { faviconFetch, bannerOk, metrics, placements, combatHud, assets: bag, screenshots: { arena: arenaShot, closeup: closeupShot } };
  }

  // 2. Desktop 1440x900: Systems Lab Live Verification
  {
    const { bag, detach } = makeListeners(cdp);
    await cdp.send('Page.navigate', { url: args.url });
    await sleep(1100);
    await waitForFrames(cdp, 6);
    await clickOrder(cdp, 'Arc-Saints');
    await sleep(700);
    await waitForFrames(cdp, 6);

    await cdp.eval(`document.querySelector('#btn-mods').click();`);
    await sleep(250);
    await waitForFrames(cdp, 4);
    const modsModalCheck = await cdp.eval(`(() => ({
      open: !document.querySelector('#mods-modal').hidden,
      moduleCheckboxCount: document.querySelectorAll('#mods-list input[type="checkbox"]').length,
      moduleNames: Array.from(document.querySelectorAll('#mods-list .mod-name, #mods-list strong')).map(e => e.textContent.trim()).slice(0, 12),
    }))()`);
    await cdp.eval(`document.querySelector('#btn-mods-all').click();`);
    await sleep(200);
    await waitForFrames(cdp, 4);
    const modsShot = await saveShot(cdp, args.outDir, 'cairnfall-loop-mods-1440x900.png');

    await cdp.eval(`document.querySelector('#btn-close-mods').click();`);
    await sleep(200);
    await waitForFrames(cdp, 4);
    const postEnableHud = await readHud(cdp);

    const modPlacements: PlacementResult[] = [];
    modPlacements.push(await tryPlaceTowerMouse(cdp, 1, [[0.34, 0.34], [0.32, 0.31], [0.37, 0.31], [0.30, 0.34]]));
    modPlacements.push(await tryPlaceTowerMouse(cdp, 2, [[0.45, 0.36], [0.46, 0.38]]));
    modPlacements.push(await tryPlaceTowerMouse(cdp, 5, [[0.49, 0.36], [0.45, 0.42]]));

    let inspectorTest: Record<string, unknown> = { opened: false };
    const p0 = modPlacements[0];
    if (p0?.ok && p0.x !== undefined && p0.y !== undefined) {
      await mouseClick(cdp, p0.x, p0.y, 'left');
      await waitForFrames(cdp, 4);
      const beforeInsp = await readHud(cdp);
      if (beforeInsp.inspectorVisible) {
        await cdp.eval(`document.querySelector('#btn-targeting')?.click();`);
        await waitForFrames(cdp, 2);
        await cdp.eval(`document.querySelector('#btn-socket-0')?.click();`);
        await sleep(100);
        const pickerCount = await cdp.eval(`document.querySelectorAll('#mod-picker button').length`);
        const firstModClicked = await cdp.eval(`(() => { const b = document.querySelector('#mod-picker button'); if (!b) return null; const t = b.textContent.replace(/\\s+/g, ' ').trim(); b.click(); return t; })()`);
        await waitForFrames(cdp, 3);
        const afterInsp = await readHud(cdp);
        let siphonToggled: string | null = null;
        if (afterInsp.siphonVisible && !afterInsp.siphonDisabled) {
          await cdp.eval(`document.querySelector('#btn-siphon')?.click();`);
          await waitForFrames(cdp, 2);
          siphonToggled = (await readHud(cdp)).siphonText;
        }
        inspectorTest = {
          opened: true,
          targetingBefore: beforeInsp.targetingText,
          targetingAfter: afterInsp.targetingText,
          pickerCount,
          installedMod: firstModClicked,
          socket0After: afterInsp.socket0Text,
          rankBadge: afterInsp.inspRankText,
          formsBadge: afterInsp.inspFormsText,
          siphonVisible: afterInsp.siphonVisible,
          siphonDisabled: afterInsp.siphonDisabled,
          siphonToggled,
        };
      }
    }

    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1435, y: 890, button: 'none' });
    await cdp.eval(`document.querySelector('#btn-wave').click();`);
    await sleep(3000);
    await waitForFrames(cdp, 8);
    const modCombatHud = await readHud(cdp);
    const modCombatShot = await saveShot(cdp, args.outDir, 'cairnfall-loop-modules-combat-1440x900.png');

    detach();
    runs.modules_1440 = { modsModalCheck, postEnableHud, modPlacements, inspectorTest, modCombatHud, assets: bag, screenshots: { modsModal: modsShot, modulesCombat: modCombatShot } };
  }

  // 3. Mobile 390x844 (DPR 2): Tightened Framing + Single-Line Header w/ Mods + Touch
  {
    const { bag, detach } = makeListeners(cdp);
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await cdp.send('Page.navigate', { url: args.url });
    await sleep(1200);
    await waitForFrames(cdp, 6);
    await clickOrder(cdp, 'Black-Glass');
    await sleep(800);
    await waitForFrames(cdp, 6);
    const metrics = await captureMetrics(cdp);

    const stack = await getStackRect(cdp);
    const beforeTouch = await readHud(cdp);
    await selectTowerByKey(cdp, 5);
    const tx = Math.round(stack.left + stack.width * 0.50);
    const ty = Math.round(stack.top + stack.height * 0.44);
    await touchTap(cdp, tx, ty);
    await waitForFrames(cdp, 3);
    const h1 = await readHud(cdp);
    let touchOk = false;
    if (h1.confirmVisible && h1.goldNum === beforeTouch.goldNum) {
      await cdp.eval(`document.querySelector('#btn-confirm-place').click();`);
      await waitForFrames(cdp, 3);
      const h2 = await readHud(cdp);
      touchOk = !h2.confirmVisible && h2.goldNum < beforeTouch.goldNum;
    }

    const addTouch = async (k: number, nx: number, ny: number): Promise<void> => {
      await selectTowerByKey(cdp, k);
      await touchTap(cdp, Math.round(stack.left + stack.width * nx), Math.round(stack.top + stack.height * ny));
      await waitForFrames(cdp, 2);
      await cdp.eval(`if (!document.querySelector('#confirm-bar').hidden) document.querySelector('#btn-confirm-place').click();`);
      await waitForFrames(cdp, 2);
    };
    await addTouch(1, 0.40, 0.39);
    await addTouch(2, 0.60, 0.39);

    await cdp.eval(`document.querySelector('#btn-wave').click();`);
    await sleep(3200);
    await waitForFrames(cdp, 8);
    const combatHud = await readHud(cdp);
    const arenaMobileShot = await saveShot(cdp, args.outDir, 'cairnfall-loop-arena-390x844.png');

    detach();
    runs.arena_v2_390 = { metrics, touchTest: { confirmShown: h1.confirmVisible, touchTwoTapPass: touchOk }, combatHud, assets: bag, screenshots: { arenaMobile: arenaMobileShot } };
  }

  cdp.close();
  const reportPath = path.join(args.outDir, 'cairnfall-loop-v2-report.json');
  fs.writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify({ reportPath, report }, null, 2));
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
