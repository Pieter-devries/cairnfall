#!/usr/bin/env node
/**
 * Reusable headless Chrome CDP render & responsive UI verifier for Cairnfall.
 * Owned by @qa-verifier (qa/**).
 *
 * Usage:
 *   node qa/redteam/render/verify-bugs.ts --cdp-port <port> --out-dir <dir> [--url http://127.0.0.1:4173]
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

interface VpHandlers {
  resp: Array<CdpListener | null>;
  console: Array<CdpListener | null>;
  exc: Array<CdpListener | null>;
  log: Array<CdpListener | null>;
}

interface ViewportOpts {
  name: string;
  width: number;
  height: number;
  dpr: number;
  mobile: boolean;
  url: string;
  outDir: string;
  modalScreenshotFile: string;
  screenshotFile: string;
  selectFaction?: string;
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
  if (!cdpPort || !Number.isFinite(cdpPort)) {
    throw new Error('Missing or invalid --cdp-port <port>');
  }
  if (!outDir) {
    throw new Error('Missing --out-dir <dir>');
  }
  return { url, cdpPort, outDir };
}

class CdpClient {
  ws: WebSocket;
  nextId: number;
  pending: Map<number, PendingEntry>;
  listeners: Map<string, CdpListener[]>;
  _vpHandlers: VpHandlers;

  constructor(wsUrl: string) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this._vpHandlers = { resp: [], console: [], exc: [], log: [] };
  }

  async open(): Promise<void> {
    if (this.ws.readyState === WebSocket.OPEN) return;
    await new Promise<void>((resolve, reject) => {
      const onOpen = (): void => {
        this.ws.removeEventListener('error', onErr);
        resolve();
      };
      const onErr = (err: Event): void => {
        this.ws.removeEventListener('open', onOpen);
        reject(new Error(`WebSocket error: ${err.type}`));
      };
      this.ws.addEventListener('open', onOpen, { once: true });
      this.ws.addEventListener('error', onErr, { once: true });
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
        if (fns) {
          for (const fn of fns) fn(msg.params ?? {});
        }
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

  async eval(expression: string): Promise<unknown> {
    const res = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    const exc = res.exceptionDetails as { text?: string } | undefined;
    if (exc) {
      throw new Error(`JS eval error: ${exc.text ?? JSON.stringify(exc)}`);
    }
    return (res.result as { value?: unknown } | undefined)?.value;
  }

  close(): void {
    this.ws.close();
  }
}

async function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitForFrames(cdp: CdpClient, count = 4): Promise<void> {
  await cdp.eval(`new Promise((resolve) => {
    let left = ${count};
    const step = () => {
      if (--left <= 0) resolve(true);
      else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  })`);
}

async function runViewportCheck(cdp: CdpClient, opts: ViewportOpts): Promise<Record<string, unknown>> {
  const {
    name,
    width,
    height,
    dpr,
    mobile,
    url,
    outDir,
    modalScreenshotFile,
    screenshotFile,
    selectFaction = 'Arc-Saints',
  } = opts;
  const httpErrors: Array<Record<string, unknown>> = [];
  const consoleErrors: string[] = [];
  const pageExceptions: string[] = [];
  const logErrors: Array<Record<string, unknown>> = [];
  const faviconResponses: Array<Record<string, unknown>> = [];
  const keyAssetResponses: Array<Record<string, unknown>> = [];

  const onResp: CdpListener = (p) => {
    const r = (p.response as Record<string, unknown> | undefined) ?? {};
    const respUrl = typeof r.url === 'string' ? r.url : '';
    const status = typeof r.status === 'number' ? r.status : 0;
    if (respUrl.includes('favicon')) {
      faviconResponses.push({ url: respUrl, status, mimeType: r.mimeType });
    }
    if (respUrl.includes('cairnfall_sim.wasm') || respUrl.includes('cairnfall_banner.jpg')) {
      keyAssetResponses.push({ url: respUrl, status, mimeType: r.mimeType });
    }
    if (status >= 400) {
      httpErrors.push({ url: respUrl, status, statusText: r.statusText, type: p.type });
    }
  };
  const onConsole: CdpListener = (p) => {
    if (p.type === 'error') {
      const args = (p.args as Array<{ value?: unknown; description?: string; type?: string }> | undefined) ?? [];
      consoleErrors.push(args.map((a) => String(a.value ?? a.description ?? a.type ?? '')).join(' '));
    }
  };
  const onException: CdpListener = (p) => {
    const details = p.exceptionDetails as { exception?: { description?: string }; text?: string } | undefined;
    pageExceptions.push(details?.exception?.description ?? details?.text ?? 'unknown exception');
  };
  const onLog: CdpListener = (p) => {
    const entry = p.entry as { level?: string; source?: string; text?: string; url?: string } | undefined;
    if (entry?.level === 'error') {
      logErrors.push({ source: entry.source, text: entry.text, url: entry.url });
    }
  };

  const idxResp = cdp._vpHandlers.resp.push(onResp) - 1;
  const idxConsole = cdp._vpHandlers.console.push(onConsole) - 1;
  const idxExc = cdp._vpHandlers.exc.push(onException) - 1;
  const idxLog = cdp._vpHandlers.log.push(onLog) - 1;

  try {
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: dpr,
      mobile,
    });
    await cdp.send('Page.navigate', { url });
    await sleep(1200);
    await waitForFrames(cdp, 6);

    const preSelect = await cdp.eval(`(() => {
      const waveEl = document.querySelector('#hud-wave');
      const iconLink = document.querySelector('link[rel="icon"]');
      const vpMeta = document.querySelector('meta[name="viewport"]');
      const bannerImg = document.querySelector('.banner-img');
      const cards = Array.from(document.querySelectorAll('#faction-grid button, #faction-grid .faction-card, .faction-card'));
      return {
        title: document.title,
        waveText: waveEl ? waveEl.textContent.trim() : null,
        hasIconLink: Boolean(iconLink),
        iconHref: iconLink ? iconLink.getAttribute('href')?.slice(0, 120) : null,
        viewportMeta: vpMeta ? vpMeta.getAttribute('content') : null,
        banner: bannerImg ? {
          src: bannerImg.getAttribute('src'),
          complete: bannerImg.complete,
          naturalWidth: bannerImg.naturalWidth,
          naturalHeight: bannerImg.naturalHeight,
        } : null,
        factionCardCount: cards.length,
        factionTitles: cards.map((c) => c.textContent.trim().replace(/\\s+/g, ' ').slice(0, 48)),
        modalVisible: !document.querySelector('#modal-backdrop')?.hidden,
      };
    })()`);

    let modalShotPath: string | null = null;
    if (modalScreenshotFile) {
      const modalShot = (await cdp.send('Page.captureScreenshot', { format: 'png' })) as { data: string };
      modalShotPath = path.join(outDir, modalScreenshotFile);
      fs.writeFileSync(modalShotPath, Buffer.from(modalShot.data, 'base64'));
    }

    const clicked = await cdp.eval(`(() => {
      const target = ${JSON.stringify(selectFaction.toLowerCase())};
      const cards = Array.from(document.querySelectorAll('#faction-grid button, #faction-grid .faction-card, .faction-card'));
      const btn = cards.find((c) => c.textContent.toLowerCase().includes(target)) || cards[0];
      if (!btn) return false;
      btn.click();
      return btn.textContent.trim().replace(/\\s+/g, ' ').slice(0, 48);
    })()`);

    await sleep(1500);
    await waitForFrames(cdp, 8);

    const faviconFetch = await cdp.eval(
      `fetch('/favicon.ico').then((r) => ({ status: r.status, contentType: r.headers.get('content-type') })).catch((e) => ({ error: String(e) }))`,
    );

    const metrics = await cdp.eval(`(() => {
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
      const hudRect = hud.getBoundingClientRect();
      const dockRect = dock ? dock.getBoundingClientRect() : null;
      const dockStyle = dock ? getComputedStyle(dock) : null;

      const checkSingleLine = (el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const rects = Array.from(range.getClientRects()).filter((r) => r.width > 0.5 && r.height > 0.5);
        const distinctTops = [];
        for (const r of rects) {
          if (!distinctTops.some((t) => Math.abs(t - r.top) < 3)) distinctTops.push(r.top);
        }
        const elRect = el.getBoundingClientRect();
        return {
          text: el.textContent.trim(),
          height: Number(elRect.height.toFixed(2)),
          width: Number(elRect.width.toFixed(2)),
          top: Number(elRect.top.toFixed(2)),
          bottom: Number(elRect.bottom.toFixed(2)),
          right: Number(elRect.right.toFixed(2)),
          whiteSpace: getComputedStyle(el).whiteSpace,
          lineCount: distinctTops.length,
          wrapped: distinctTops.length > 1,
        };
      };

      const glCtx = gl.getContext('webgl2') || gl.getContext('webgl');
      const glInfo = glCtx ? {
        version: glCtx.getParameter(glCtx.VERSION),
        renderer: glCtx.getParameter(glCtx.RENDERER),
        drawingBufferWidth: glCtx.drawingBufferWidth,
        drawingBufferHeight: glCtx.drawingBufferHeight,
        glError: glCtx.getError(),
      } : null;

      const expectedW = Math.round(stack.clientWidth * dpr);
      const expectedH = Math.round(stack.clientHeight * dpr);
      const glAspect = gl.height > 0 ? gl.width / gl.height : 0;
      const cssAspect = glRect.height > 0 ? glRect.width / glRect.height : 0;
      const hudAspect = hud.height > 0 ? hud.width / hud.height : 0;

      const dockBtnMetrics = dockBtns.map((b, i) => {
        const r = b.getBoundingClientRect();
        const cs = getComputedStyle(b);
        return {
          index: i,
          label: b.textContent.trim().replace(/\\s+/g, ' ').slice(0, 32),
          width: Number(r.width.toFixed(2)),
          height: Number(r.height.toFixed(2)),
          top: Number(r.top.toFixed(2)),
          left: Number(r.left.toFixed(2)),
          right: Number(r.right.toFixed(2)),
          gridColumn: cs.gridColumn,
        };
      });

      const lastBtn = dockBtnMetrics[dockBtnMetrics.length - 1] || null;
      const dockInnerW = dockRect ? dockRect.width - parseFloat(dockStyle.paddingLeft || '0') - parseFloat(dockStyle.paddingRight || '0') : 0;

      const headerRect = header ? header.getBoundingClientRect() : null;
      const actionsRect = hudActions ? hudActions.getBoundingClientRect() : null;

      return {
        window: { innerWidth: window.innerWidth, innerHeight: window.innerHeight, devicePixelRatio: dpr, scrollWidth: document.documentElement.scrollWidth, scrollHeight: document.documentElement.scrollHeight },
        modalHiddenAfterSelect: Boolean(document.querySelector('#modal-backdrop')?.hidden),
        waveText: document.querySelector('#hud-wave')?.textContent.trim(),
        runtimeBadge: document.querySelector('#hud-runtime')?.textContent.trim(),
        modelsBadge: document.querySelector('#hud-models')?.textContent.trim(),
        canvas: {
          stackClientWidth: stack.clientWidth,
          stackClientHeight: stack.clientHeight,
          stackRect: { w: Number(stackRect.width.toFixed(2)), h: Number(stackRect.height.toFixed(2)), top: Number(stackRect.top.toFixed(2)), bottom: Number(stackRect.bottom.toFixed(2)) },
          glBacking: { w: gl.width, h: gl.height },
          glCss: { w: Number(glRect.width.toFixed(2)), h: Number(glRect.height.toFixed(2)) },
          hudBacking: { w: hud.width, h: hud.height },
          hudCss: { w: Number(hudRect.width.toFixed(2)), h: Number(hudRect.height.toFixed(2)) },
          expectedBacking: { w: expectedW, h: expectedH },
          glWidthDiffPx: gl.width - expectedW,
          glHeightDiffPx: gl.height - expectedH,
          hudWidthDiffPx: hud.width - expectedW,
          hudHeightDiffPx: hud.height - expectedH,
          glAspect: Number(glAspect.toFixed(5)),
          cssAspect: Number(cssAspect.toFixed(5)),
          hudAspect: Number(hudAspect.toFixed(5)),
          aspectDiff: Number(Math.abs(glAspect - cssAspect).toFixed(6)),
          glInfo,
        },
        header: {
          width: headerRect ? Number(headerRect.width.toFixed(2)) : null,
          height: headerRect ? Number(headerRect.height.toFixed(2)) : null,
          overflowX: header ? header.scrollWidth > header.clientWidth + 1 : false,
          actionsOverflowX: hudActions ? hudActions.scrollWidth > hudActions.clientWidth + 1 : false,
          actionsWidth: actionsRect ? Number(actionsRect.width.toFixed(2)) : null,
          badges: badges.map(checkSingleLine),
        },
        dock: {
          count: dockBtns.length,
          gridTemplateColumns: dockStyle ? dockStyle.gridTemplateColumns : null,
          width: dockRect ? Number(dockRect.width.toFixed(2)) : null,
          innerWidth: Number(dockInnerW.toFixed(2)),
          lastBtnWidthDiffFromInner: lastBtn ? Number(Math.abs(lastBtn.width - dockInnerW).toFixed(2)) : null,
          buttons: dockBtnMetrics,
        },
      };
    })()`);

    const shot = (await cdp.send('Page.captureScreenshot', { format: 'png' })) as { data: string };
    const shotPath = path.join(outDir, screenshotFile);
    fs.writeFileSync(shotPath, Buffer.from(shot.data, 'base64'));

    return {
      name,
      viewport: { width, height, dpr, mobile },
      modalScreenshot: modalShotPath,
      screenshot: shotPath,
      preSelect,
      selectedFaction: clicked,
      faviconFetch,
      faviconResponses,
      keyAssetResponses,
      httpErrors,
      consoleErrors,
      pageExceptions,
      logErrors,
      metrics,
    };
  } finally {
    cdp._vpHandlers.resp[idxResp] = null;
    cdp._vpHandlers.console[idxConsole] = null;
    cdp._vpHandlers.exc[idxExc] = null;
    cdp._vpHandlers.log[idxLog] = null;
  }
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv);
  fs.mkdirSync(args.outDir, { recursive: true });

  const targetsResp = await fetch(`http://127.0.0.1:${args.cdpPort}/json/list`);
  if (!targetsResp.ok) throw new Error(`Failed to list CDP targets: ${targetsResp.status}`);
  const targets = (await targetsResp.json()) as Array<{ type?: string; webSocketDebuggerUrl?: string }>;
  const pageTarget = targets.find((t) => t.type === 'page') ?? targets[0];
  if (!pageTarget?.webSocketDebuggerUrl) {
    throw new Error('No page target with webSocketDebuggerUrl found');
  }

  const cdp = new CdpClient(pageTarget.webSocketDebuggerUrl);
  await cdp.open();

  cdp.on('Network.responseReceived', (p) => cdp._vpHandlers.resp.forEach((fn) => fn?.(p)));
  cdp.on('Runtime.consoleAPICalled', (p) => cdp._vpHandlers.console.forEach((fn) => fn?.(p)));
  cdp.on('Runtime.exceptionThrown', (p) => cdp._vpHandlers.exc.forEach((fn) => fn?.(p)));
  cdp.on('Log.entryAdded', (p) => cdp._vpHandlers.log.forEach((fn) => fn?.(p)));

  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Network.enable');
  await cdp.send('Log.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });

  const results: Array<Record<string, unknown>> = [];
  results.push(await runViewportCheck(cdp, {
    name: 'desktop-1440x900',
    width: 1440,
    height: 900,
    dpr: 1,
    mobile: false,
    url: args.url,
    outDir: args.outDir,
    modalScreenshotFile: 'cairnfall-modal-1440x900.png',
    screenshotFile: 'cairnfall-desktop-1440x900.png',
    selectFaction: 'Arc-Saints',
  }));
  results.push(await runViewportCheck(cdp, {
    name: 'desktop-1280x720',
    width: 1280,
    height: 720,
    dpr: 1,
    mobile: false,
    url: args.url,
    outDir: args.outDir,
    modalScreenshotFile: 'cairnfall-modal-1280x720.png',
    screenshotFile: 'cairnfall-desktop-1280x720.png',
    selectFaction: 'Drowned Oath',
  }));
  results.push(await runViewportCheck(cdp, {
    name: 'mobile-390x844',
    width: 390,
    height: 844,
    dpr: 2,
    mobile: true,
    url: args.url,
    outDir: args.outDir,
    modalScreenshotFile: 'cairnfall-modal-390x844.png',
    screenshotFile: 'cairnfall-mobile-390x844.png',
    selectFaction: 'Arc-Saints',
  }));

  cdp.close();

  const reportPath = path.join(args.outDir, 'qa-render-report.json');
  fs.writeFileSync(reportPath, `${JSON.stringify({ timestamp: new Date().toISOString(), results }, null, 2)}\n`);
  console.log(JSON.stringify({ reportPath, results }, null, 2));
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
