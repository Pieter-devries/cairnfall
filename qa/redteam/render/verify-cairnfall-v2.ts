#!/usr/bin/env node
/**
 * Cairnfall Cycle 1 Live Headless Chrome WebGL2 Audit
 * Tests:
 *  - High-pop naming canon (Drowned Oath, Arc-Saints, Briar-Graft, Black-Glass)
 *  - Assets (cairnfall_sim.wasm, 28 GLBs, cairnfall_banner.jpg, SVG favicon + 204)
 *  - Canvas backing / DPR 0px mismatch & gl.getError() === 0 across 1440x900, 1280x720, 390x844
 *  - #wave-preview (actName + tag), #wave-toast, mobile single-line badges, desktop full-width 5th button
 *  - Real mouse combat setup + closeup zoom/orbit at 1440x900 (Arc-Saints)
 *  - Real combat setup at 1280x720 (Drowned Oath)
 *  - Real Input.dispatchTouchEvent two-tap ghost placement + confirm bar test at 390x844 (Black-Glass)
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
}

type CdpListener = (params: Record<string, unknown>) => void;

interface VpListeners {
  resp: Array<CdpListener | null>;
  con: Array<CdpListener | null>;
  exc: Array<CdpListener | null>;
  log: Array<CdpListener | null>;
}

interface HudState {
  goldText: string;
  goldNum: number;
  lives: string | undefined;
  wave: string | undefined;
  path: number;
  speed: string | undefined;
  runtimeBadge: string | undefined;
  modelsBadge: string | undefined;
  confirmVisible: boolean;
  confirmLabel: string | null;
  inspectorVisible: boolean;
  inspTitle: string | null;
  wavePreviewVisible: boolean;
  wavePreviewText: string | null;
  wpMeta: string | null;
  wpTag: string | null;
  wpName: string | null;
  toastVisible: boolean;
  toastText: string | null;
}

interface StackRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface PlacementResult {
  ok: boolean;
  label: string | null;
  x?: number;
  y?: number;
  norm?: [number, number];
  goldBefore: number;
  goldAfter: number;
  pathAfter?: number;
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
  if (!cdpPort || !Number.isFinite(cdpPort)) throw new Error('Missing --cdp-port <port>');
  if (!outDir) throw new Error('Missing --out-dir <dir>');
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
    this._vp = { resp: [], con: [], exc: [], log: [] };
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
    const res = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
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
  await cdp.eval(`new Promise((resolve) => {
    let left = ${count};
    const step = () => (--left <= 0 ? resolve(true) : requestAnimationFrame(step));
    requestAnimationFrame(step);
  })`);
}

async function mouseClick(cdp: CdpClient, x: number, y: number, button = 'left'): Promise<void> {
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
  await sleep(40);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button, clickCount: 1 });
  await sleep(40);
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button, clickCount: 1 });
  await sleep(80);
}

async function touchTap(cdp: CdpClient, x: number, y: number): Promise<void> {
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 }],
  });
  await sleep(60);
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
  await sleep(120);
}

async function rightDrag(
  cdp: CdpClient,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  steps = 10,
): Promise<void> {
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x1, y: y1, button: 'none' });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x1, y: y1, button: 'right', buttons: 2, clickCount: 1 });
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    await cdp.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: x1 + (x2 - x1) * t,
      y: y1 + (y2 - y1) * t,
      button: 'right',
      buttons: 2,
    });
    await sleep(25);
  }
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x2, y: y2, button: 'right', buttons: 0, clickCount: 1 });
  await sleep(80);
}

async function readHud(cdp: CdpClient): Promise<HudState> {
  return cdp.eval<HudState>(`(() => {
    const g = (s) => document.querySelector(s);
    const goldText = g('#hud-gold')?.textContent.trim() || '';
    const confirmBar = g('#confirm-bar');
    const inspector = g('#tower-inspector');
    const wp = g('#wave-preview');
    const toast = g('#wave-toast');
    return {
      goldText,
      goldNum: parseInt(goldText, 10),
      lives: g('#hud-lives')?.textContent.trim(),
      wave: g('#hud-wave')?.textContent.trim(),
      path: parseInt(g('#hud-path')?.textContent.trim() || '0', 10),
      speed: g('#btn-speed')?.textContent.trim(),
      runtimeBadge: g('#hud-runtime')?.textContent.trim(),
      modelsBadge: g('#hud-models')?.textContent.trim(),
      confirmVisible: Boolean(confirmBar && !confirmBar.hidden),
      confirmLabel: g('#confirm-label')?.textContent.trim() || null,
      inspectorVisible: Boolean(inspector && !inspector.hidden),
      inspTitle: g('#insp-title')?.textContent.trim() || null,
      wavePreviewVisible: Boolean(wp && !wp.hidden),
      wavePreviewText: wp ? wp.textContent.replace(/\\s+/g, ' ').trim() : null,
      wpMeta: g('#wp-meta')?.textContent.trim() || null,
      wpTag: g('#wp-tag')?.textContent.trim() || null,
      wpName: g('#wp-name')?.textContent.trim() || null,
      toastVisible: Boolean(toast && !toast.hidden),
      toastText: toast ? toast.textContent.replace(/\\s+/g, ' ').trim() : null,
    };
  })()`);
}

async function selectTowerByKey(cdp: CdpClient, hotkey: number): Promise<string | null> {
  const ok = await cdp.eval<string | null>(`(() => {
    const btns = Array.from(document.querySelectorAll('#tower-dock .dock-btn'));
    const b = btns.find((el) => el.querySelector('.dock-key')?.textContent.trim() === ${JSON.stringify(String(hotkey))});
    if (!b) return null;
    b.click();
    return b.textContent.replace(/\\s+/g, ' ').trim();
  })()`);
  await sleep(60);
  return ok;
}

async function getStackRect(cdp: CdpClient): Promise<StackRect> {
  return cdp.eval<StackRect>(`(() => {
    const r = document.querySelector('#canvas-stack').getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height };
  })()`);
}

async function tryPlaceTowerMouse(
  cdp: CdpClient,
  hotkey: number,
  normPoints: Array<[number, number]>,
): Promise<PlacementResult> {
  const label = await selectTowerByKey(cdp, hotkey);
  const stack = await getStackRect(cdp);
  const before = await readHud(cdp);
  for (const [nx, ny] of normPoints) {
    const x = Math.round(stack.left + stack.width * nx);
    const y = Math.round(stack.top + stack.height * ny);
    await mouseClick(cdp, x, y, 'left');
    await waitForFrames(cdp, 2);
    const after = await readHud(cdp);
    if (after.goldNum < before.goldNum) {
      return { ok: true, label, x, y, norm: [nx, ny], goldBefore: before.goldNum, goldAfter: after.goldNum, pathAfter: after.path };
    }
  }
  return { ok: false, label, goldBefore: before.goldNum, goldAfter: (await readHud(cdp)).goldNum };
}

async function captureMetrics(cdp: CdpClient): Promise<unknown> {
  return cdp.eval(`(() => {
    const dpr = window.devicePixelRatio || 1;
    const stack = document.querySelector('#canvas-stack');
    const gl = document.querySelector('#gl-canvas');
    const hud = document.querySelector('#hud-canvas');
    const header = document.querySelector('.top-hud');
    const hudActions = document.querySelector('.hud-actions');
    const badges = Array.from(document.querySelectorAll('.badge'));
    const dock = document.querySelector('#tower-dock');
    const dockBtns = Array.from(document.querySelectorAll('#tower-dock .dock-btn'));
    const stackRect = stack.getBoundingClientRect();
    const glRect = gl.getBoundingClientRect();
    const dockRect = dock ? dock.getBoundingClientRect() : null;
    const dockStyle = dock ? getComputedStyle(dock) : null;
    const glCtx = gl.getContext('webgl2') || gl.getContext('webgl');
    const checkSingleLine = (el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const rects = Array.from(range.getClientRects()).filter((r) => r.width > 0.5 && r.height > 0.5);
      const tops = [];
      for (const r of rects) if (!tops.some((t) => Math.abs(t - r.top) < 3)) tops.push(r.top);
      return {
        text: el.textContent.trim(),
        lineCount: tops.length,
        wrapped: tops.length > 1,
        height: Number(el.getBoundingClientRect().height.toFixed(2)),
      };
    };
    const expectedW = Math.round(stack.clientWidth * dpr);
    const expectedH = Math.round(stack.clientHeight * dpr);
    const glAspect = gl.height > 0 ? gl.width / gl.height : 0;
    const cssAspect = glRect.height > 0 ? glRect.width / glRect.height : 0;
    const dockInnerW = dockRect ? dockRect.width - parseFloat(dockStyle.paddingLeft || '0') - parseFloat(dockStyle.paddingRight || '0') : 0;
    const dockBtnMetrics = dockBtns.map((b, i) => {
      const r = b.getBoundingClientRect();
      return {
        index: i,
        label: b.textContent.replace(/\\s+/g, ' ').trim(),
        width: Number(r.width.toFixed(2)),
        height: Number(r.height.toFixed(2)),
        gridColumn: getComputedStyle(b).gridColumn,
      };
    });
    const lastBtn = dockBtnMetrics[dockBtnMetrics.length - 1] || null;
    return {
      dpr,
      stackClient: { w: stack.clientWidth, h: stack.clientHeight },
      glBacking: { w: gl.width, h: gl.height },
      hudBacking: { w: hud.width, h: hud.height },
      expectedBacking: { w: expectedW, h: expectedH },
      glWidthDiffPx: gl.width - expectedW,
      glHeightDiffPx: gl.height - expectedH,
      hudWidthDiffPx: hud.width - expectedW,
      hudHeightDiffPx: hud.height - expectedH,
      aspectDiff: Number(Math.abs(glAspect - cssAspect).toFixed(6)),
      glError: glCtx ? glCtx.getError() : -1,
      glVersion: glCtx ? glCtx.getParameter(glCtx.VERSION) : null,
      headerOverflowX: header ? header.scrollWidth > header.clientWidth + 1 : false,
      actionsOverflowX: hudActions ? hudActions.scrollWidth > hudActions.clientWidth + 1 : false,
      badges: badges.map(checkSingleLine),
      dockInnerWidth: Number(dockInnerW.toFixed(2)),
      lastBtnWidthDiffFromInner: lastBtn ? Number(Math.abs(lastBtn.width - dockInnerW).toFixed(2)) : null,
      dockButtons: dockBtnMetrics,
      scrollOverflowX: document.documentElement.scrollWidth > window.innerWidth,
      scrollOverflowY: document.documentElement.scrollHeight > window.innerHeight,
    };
  })()`);
}

async function saveShot(cdp: CdpClient, outDir: string, file: string): Promise<string> {
  const shot = (await cdp.send('Page.captureScreenshot', { format: 'png' })) as { data: string };
  const p = path.join(outDir, file);
  fs.writeFileSync(p, Buffer.from(shot.data, 'base64'));
  return p;
}

function makeListeners(cdp: CdpClient): {
  bag: Record<string, unknown[]>;
  detach: () => void;
} {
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
    if (status >= 400) httpErrors.push({ url: respUrl, status, statusText: r.statusText });
  };
  const onConsole: CdpListener = (p) => {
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
    const entry = p.entry as { level?: string; source?: string; text?: string; url?: string } | undefined;
    if (entry?.level === 'error') logErrors.push({ source: entry.source, text: entry.text, url: entry.url });
  };
  const ids = {
    resp: cdp._vp.resp.push(onResp) - 1,
    con: cdp._vp.con.push(onConsole) - 1,
    exc: cdp._vp.exc.push(onExc) - 1,
    log: cdp._vp.log.push(onLog) - 1,
  };
  const detach = (): void => {
    cdp._vp.resp[ids.resp] = null;
    cdp._vp.con[ids.con] = null;
    cdp._vp.exc[ids.exc] = null;
    cdp._vp.log[ids.log] = null;
  };
  return { bag, detach };
}

async function inspectStartModal(cdp: CdpClient): Promise<unknown> {
  return cdp.eval(`(() => {
    const icon = document.querySelector('link[rel="icon"]');
    const banner = document.querySelector('.banner-img');
    const cards = Array.from(document.querySelectorAll('#faction-grid .faction-card'));
    return {
      title: document.title,
      waveText: document.querySelector('#hud-wave')?.textContent.trim(),
      hasSvgIcon: Boolean(icon && (icon.getAttribute('href') || '').startsWith('data:image/svg+xml')),
      banner: banner ? {
        src: banner.getAttribute('src'),
        complete: banner.complete,
        naturalWidth: banner.naturalWidth,
        naturalHeight: banner.naturalHeight,
      } : null,
      orderNames: cards.map((c) => c.querySelector('strong')?.textContent.trim()),
      orderSignatures: cards.map((c) => c.querySelector('.faction-sig')?.textContent.trim()),
    };
  })()`);
}

async function clickOrder(cdp: CdpClient, name: string): Promise<unknown> {
  return cdp.eval(`(() => {
    const target = ${JSON.stringify(name.toLowerCase())};
    const cards = Array.from(document.querySelectorAll('#faction-grid .faction-card'));
    const c = cards.find((el) => el.textContent.toLowerCase().includes(target));
    if (!c) return false;
    c.click();
    return c.querySelector('strong')?.textContent.trim() || true;
  })()`);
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
  cdp.on('Network.responseReceived', (p) => cdp._vp.resp.forEach((f) => f?.(p)));
  cdp.on('Runtime.consoleAPICalled', (p) => cdp._vp.con.forEach((f) => f?.(p)));
  cdp.on('Runtime.exceptionThrown', (p) => cdp._vp.exc.forEach((f) => f?.(p)));
  cdp.on('Log.entryAdded', (p) => cdp._vp.log.forEach((f) => f?.(p)));

  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Network.enable');
  await cdp.send('Log.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });

  const viewports: Record<string, unknown> = {};
  const report = { timestamp: new Date().toISOString(), viewports };

  // 1. Desktop 1440x900 (DPR 1): Modal + Arc-Saints combat + Closeup
  {
    const { bag, detach } = makeListeners(cdp);
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Page.navigate', { url: args.url });
    await sleep(1200);
    await waitForFrames(cdp, 6);

    const modalInfo = await inspectStartModal(cdp);
    const modalShot = await saveShot(cdp, args.outDir, 'cairnfall-final-modal-1440x900.png');
    const orderChosen = await clickOrder(cdp, 'Arc-Saints');
    await sleep(900);
    await waitForFrames(cdp, 6);

    const faviconFetch = await cdp.eval(`fetch('/favicon.ico').then(r => r.status).catch(e => String(e))`);
    const preCombatHud = await readHud(cdp);
    const metrics = await captureMetrics(cdp);

    const placements: PlacementResult[] = [];
    placements.push(await tryPlaceTowerMouse(cdp, 1, [[0.45, 0.36], [0.46, 0.34], [0.43, 0.38]]));
    placements.push(await tryPlaceTowerMouse(cdp, 2, [[0.55, 0.36], [0.54, 0.34], [0.57, 0.38]]));
    placements.push(await tryPlaceTowerMouse(cdp, 3, [[0.50, 0.43], [0.50, 0.41], [0.49, 0.46]]));
    placements.push(await tryPlaceTowerMouse(cdp, 5, [[0.44, 0.49], [0.46, 0.49], [0.42, 0.44]]));

    const unaffordableActiveCheck = await cdp.eval(`(() => {
      const btn = document.querySelector('#tower-dock .dock-btn:last-child');
      if (!btn) return null;
      const cs = getComputedStyle(btn);
      return {
        classes: btn.className,
        borderColor: cs.borderColor,
        boxShadow: cs.boxShadow,
        opacity: cs.opacity,
      };
    })()`);

    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1435, y: 890, button: 'none' });
    await cdp.eval(`document.querySelector('#btn-wave').click();`);
    await sleep(3200);
    await waitForFrames(cdp, 8);

    const combatHud = await readHud(cdp);
    const combatShot = await saveShot(cdp, args.outDir, 'cairnfall-final-combat-1440x900.png');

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
    const closeupHud = await readHud(cdp);
    const closeupShot = await saveShot(cdp, args.outDir, 'cairnfall-final-closeup-1440x900.png');

    await cdp.eval(`const sb = document.querySelector('#btn-speed'); sb.click(); sb.click();`);
    let toastCheck: Record<string, unknown> | null = null;
    for (let i = 0; i < 20; i += 1) {
      await sleep(300);
      const h = await readHud(cdp);
      if (h.toastVisible) {
        toastCheck = {
          text: h.toastText,
          rect: await cdp.eval(`(() => {
            const t = document.querySelector('#wave-toast');
            const r = t.getBoundingClientRect();
            const cs = getComputedStyle(t);
            return { top: Number(r.top.toFixed(1)), height: Number(r.height.toFixed(1)), width: Number(r.width.toFixed(1)), borderRadius: cs.borderRadius };
          })()`),
        };
        break;
      }
    }

    detach();
    viewports['1440x900'] = {
      modalInfo,
      orderChosen,
      faviconFetch,
      preCombatHud,
      placements,
      unaffordableActiveCheck,
      combatHud,
      closeupHud,
      toastCheck,
      metrics,
      assets: bag,
      screenshots: { modal: modalShot, combat: combatShot, closeup: closeupShot },
    };
  }

  // 2. Desktop 1280x720 (DPR 1): Drowned Oath combat
  {
    const { bag, detach } = makeListeners(cdp);
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Page.navigate', { url: args.url });
    await sleep(1100);
    await waitForFrames(cdp, 6);

    const orderChosen = await clickOrder(cdp, 'Drowned Oath');
    await sleep(800);
    await waitForFrames(cdp, 6);
    const metrics = await captureMetrics(cdp);
    const preCombatHud = await readHud(cdp);

    const placements: PlacementResult[] = [];
    placements.push(await tryPlaceTowerMouse(cdp, 5, [[0.50, 0.39], [0.50, 0.42], [0.46, 0.38]]));
    placements.push(await tryPlaceTowerMouse(cdp, 1, [[0.44, 0.36], [0.44, 0.41], [0.42, 0.46]]));
    placements.push(await tryPlaceTowerMouse(cdp, 4, [[0.56, 0.36], [0.56, 0.41], [0.58, 0.46]]));

    await cdp.eval(`document.querySelector('#btn-speed').click(); document.querySelector('#btn-wave').click();`);
    await sleep(3400);
    await waitForFrames(cdp, 8);
    const combatHud = await readHud(cdp);
    const combatShot = await saveShot(cdp, args.outDir, 'cairnfall-final-combat-1280x720.png');

    detach();
    viewports['1280x720'] = {
      orderChosen,
      preCombatHud,
      placements,
      combatHud,
      metrics,
      assets: bag,
      screenshots: { combat: combatShot },
    };
  }

  // 3. Mobile 390x844 (DPR 2): Modal + Real Touch Two-Tap Test + Black-Glass combat
  {
    const { bag, detach } = makeListeners(cdp);
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await cdp.send('Page.navigate', { url: args.url });
    await sleep(1200);
    await waitForFrames(cdp, 6);

    const modalInfo = await inspectStartModal(cdp);
    const modalShot = await saveShot(cdp, args.outDir, 'cairnfall-final-modal-390x844.png');
    const orderChosen = await clickOrder(cdp, 'Black-Glass');
    await sleep(900);
    await waitForFrames(cdp, 6);

    const metrics = await captureMetrics(cdp);
    const preTouchHud = await readHud(cdp);
    const stack = await getStackRect(cdp);

    await selectTowerByKey(cdp, 5);
    const tapX = Math.round(stack.left + stack.width * 0.50);
    const tapY = Math.round(stack.top + stack.height * 0.44);
    await touchTap(cdp, tapX, tapY);
    await waitForFrames(cdp, 4);
    const afterFirstTouch = await readHud(cdp);

    let touchTest: Record<string, unknown> = {
      tapCoord: [tapX, tapY],
      goldBefore: preTouchHud.goldNum,
      pathBefore: preTouchHud.path,
      confirmBarShownAfterFirstTap: afterFirstTouch.confirmVisible,
      confirmLabel: afterFirstTouch.confirmLabel,
      goldUnchangedBeforeConfirm: afterFirstTouch.goldNum === preTouchHud.goldNum,
    };
    if (afterFirstTouch.confirmVisible) {
      await cdp.eval(`document.querySelector('#btn-confirm-place').click()`);
      await waitForFrames(cdp, 4);
      const afterConfirm = await readHud(cdp);
      touchTest = {
        ...touchTest,
        confirmHiddenAfterBuild: !afterConfirm.confirmVisible,
        goldAfterConfirm: afterConfirm.goldNum,
        pathAfterConfirm: afterConfirm.path,
        towerBuiltAndGoldDeducted: afterConfirm.goldNum < preTouchHud.goldNum,
        pathUpdated: afterConfirm.path !== preTouchHud.path,
      };
    }

    const placeViaTouch = async (
      hotkey: number,
      pts: Array<[number, number]>,
    ): Promise<Record<string, unknown>> => {
      await selectTowerByKey(cdp, hotkey);
      const b = await readHud(cdp);
      for (const [nx, ny] of pts) {
        const x = Math.round(stack.left + stack.width * nx);
        const y = Math.round(stack.top + stack.height * ny);
        await touchTap(cdp, x, y);
        await waitForFrames(cdp, 3);
        const h1 = await readHud(cdp);
        if (h1.confirmVisible && h1.goldNum === b.goldNum) {
          await cdp.eval(`document.querySelector('#btn-confirm-place').click()`);
          await waitForFrames(cdp, 3);
          const h2 = await readHud(cdp);
          if (h2.goldNum < b.goldNum) {
            return { ok: true, hotkey, x, y, goldBefore: b.goldNum, goldAfter: h2.goldNum, pathAfter: h2.path };
          }
        }
      }
      return { ok: false, hotkey };
    };
    const touchExtra: Array<Record<string, unknown>> = [];
    touchExtra.push(await placeViaTouch(1, [[0.42, 0.39], [0.39, 0.42], [0.36, 0.44]]));
    touchExtra.push(await placeViaTouch(2, [[0.58, 0.39], [0.61, 0.42], [0.64, 0.44]]));

    await cdp.eval(`document.querySelector('#btn-wave').click();`);
    await sleep(3200);
    await waitForFrames(cdp, 8);
    const combatHud = await readHud(cdp);
    const combatShot = await saveShot(cdp, args.outDir, 'cairnfall-final-combat-390x844.png');

    detach();
    viewports['390x844'] = {
      modalInfo,
      orderChosen,
      preTouchHud,
      touchTest,
      touchExtra,
      combatHud,
      metrics,
      assets: bag,
      screenshots: { modal: modalShot, combat: combatShot },
    };
  }

  cdp.close();
  const reportPath = path.join(args.outDir, 'cairnfall-final-report.json');
  fs.writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify({ reportPath, report }, null, 2));
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
