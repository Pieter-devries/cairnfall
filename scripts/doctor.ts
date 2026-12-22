#!/usr/bin/env node
/**
 * Preflight readiness doctor for Cairnfall Studio.
 * Owned by @coding-manager.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

interface CheckResult {
  label: string;
  status: 'PASS' | 'WARN' | 'FAIL' | 'INFO';
  detail: string;
}

interface RoleConfig {
  readOnly?: boolean;
  department?: string;
  tier?: string;
  division?: string;
  owns?: string[];
}

interface Hierarchy {
  roles?: Record<string, RoleConfig>;
}

interface HooksJson {
  'cairnfall-hierarchy-guard'?: {
    PreToolUse?: unknown[];
  };
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const results: CheckResult[] = [];
function check(label: string, status: CheckResult['status'], detail: string): void {
  results.push({ label, status, detail });
}

function cmdOutput(bin: string, args: string[] = []): string | null {
  try {
    return execFileSync(bin, args, {
      cwd: rootDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null;
  }
}

// 1. Git repository
const inGit = fs.existsSync(path.join(rootDir, '.git'));
if (inGit) {
  const branch = cmdOutput('git', ['rev-parse', '--abbrev-ref', 'HEAD']) || 'unknown';
  const status = cmdOutput('git', ['status', '--porcelain']) || '';
  const dirtyCount = status ? status.split('\n').filter(Boolean).length : 0;
  check(
    'Git repository',
    'PASS',
    `branch=${branch}, ${dirtyCount === 0 ? 'clean' : `${dirtyCount} uncommitted path(s)`}`,
  );
} else {
  check(
    'Git repository',
    'WARN',
    'not initialized (required for /swarm workspace:"share" and .agents/ discovery)',
  );
}

// 2. Node.js
const nodeVer = process.version;
check('Node.js', 'PASS', nodeVer);

// 3. TypeScript compiler (tsc) & built browser bundle (dist/app/main.js)
const localTsc = path.join(rootDir, 'node_modules', '.bin', 'tsc');
const tscVer = fs.existsSync(localTsc)
  ? cmdOutput(localTsc, ['--version'])
  : cmdOutput('tsc', ['--version']);
if (tscVer) {
  check('TypeScript (tsc)', 'PASS', tscVer);
} else {
  check('TypeScript (tsc)', 'FAIL', 'tsc missing (run: npm install)');
}

const appEntry = path.join(rootDir, 'dist', 'app', 'main.js');
if (fs.existsSync(appEntry)) {
  const bytes = fs.statSync(appEntry).size;
  check('TS app bundle', bytes > 0 ? 'PASS' : 'WARN', `dist/app/main.js (${bytes} bytes)`);
} else {
  check('TS app bundle', 'WARN', 'dist/app/main.js not built yet (run: npm run build:ts)');
}

// 4. Rust toolchain
const rustcVer = cmdOutput('rustc', ['--version']);
const cargoVer = cmdOutput('cargo', ['--version']);
if (rustcVer && cargoVer) {
  check('Rust toolchain', 'PASS', `${rustcVer}`);
} else {
  check('Rust toolchain', 'FAIL', 'rustc or cargo missing on PATH');
}

// 5. wasm32-unknown-unknown sysroot
const sysroot = cmdOutput('rustc', ['--print', 'sysroot']);
const wasmSysroot = sysroot ? path.join(sysroot, 'lib', 'rustlib', 'wasm32-unknown-unknown') : null;
if (wasmSysroot && fs.existsSync(wasmSysroot)) {
  check('Rust WASM target', 'PASS', wasmSysroot);
} else {
  check(
    'Rust WASM target',
    'WARN',
    'missing (Arch: sudo pacman -S rust-wasm | rustup: rustup target add wasm32-unknown-unknown)',
  );
}

// 6. Compiled WASM kernel
const wasmBin = path.join(rootDir, 'dist', 'cairnfall_sim.wasm');
if (fs.existsSync(wasmBin)) {
  const bytes = fs.statSync(wasmBin).size;
  check('WASM kernel binary', bytes > 0 ? 'PASS' : 'WARN', `dist/cairnfall_sim.wasm (${bytes} bytes)`);
} else {
  check('WASM kernel binary', 'WARN', 'not built yet (run: npm run build:wasm)');
}

// 7. cairnfall-forge + 28 GLB models
const forgeCargo = path.join(rootDir, 'crates', 'cairnfall-forge', 'Cargo.toml');
const modelsDir = path.join(rootDir, 'assets', 'models');
const glbCount = fs.existsSync(modelsDir)
  ? fs.readdirSync(modelsDir).filter((f) => f.endsWith('.glb')).length
  : 0;
check(
  '3D Models (forge/GLB)',
  fs.existsSync(forgeCargo) && glbCount >= 28 ? 'PASS' : 'WARN',
  `cairnfall-forge=${fs.existsSync(forgeCargo) ? 'present' : 'missing'}, ${glbCount} .glb model(s)`,
);

// 8. Optional upstream Sculta / Forma CLI
const scultaVer =
  cmdOutput('sculta', ['--version']) ||
  cmdOutput('sculta-3d', ['--version']) ||
  cmdOutput('forma', ['--version']);
check('Sculta CLI (3D)', scultaVer ? 'PASS' : 'INFO', scultaVer || 'not on PATH (using cairnfall-forge offline fallback)');

// 9. agy CLI for headless cheap scouts
const localAgy = path.join(os.homedir(), '.local', 'bin', 'agy');
const agyFound = fs.existsSync(localAgy) ? localAgy : cmdOutput('which', ['agy']);
check('agy CLI (Research Arm)', agyFound ? 'PASS' : 'WARN', agyFound || 'not found (fallback: ollama:gemma4)');

// 10. Org hierarchy + Research Arm
const hierarchyPath = path.join(rootDir, 'org', 'hierarchy.json');
if (fs.existsSync(hierarchyPath)) {
  const h = JSON.parse(fs.readFileSync(hierarchyPath, 'utf8')) as Hierarchy;
  const roles = Object.entries(h.roles || {});
  const scouts = roles.filter(([, cfg]) => cfg.readOnly === true);
  check(
    'Org & Research Arm',
    h.roles?.['research-manager'] && scouts.length >= 5 ? 'PASS' : 'WARN',
    `${roles.length} roles total, research-manager=${Boolean(h.roles?.['research-manager'])}, ${scouts.length} read-only scout(s)`,
  );
} else {
  check('Org & Research Arm', 'FAIL', 'org/hierarchy.json missing');
}

// 11. .agents/hooks.json
const hooksPath = path.join(rootDir, '.agents', 'hooks.json');
if (fs.existsSync(hooksPath)) {
  try {
    const hooks = JSON.parse(fs.readFileSync(hooksPath, 'utf8')) as HooksJson;
    const guardOk = Boolean(hooks['cairnfall-hierarchy-guard']?.PreToolUse?.length);
    const rawHooks = fs.readFileSync(hooksPath, 'utf8');
    const usesTs = rawHooks.includes('agent-hook-guard.ts');
    check(
      'Swarm hooks (.agents)',
      guardOk ? (usesTs ? 'PASS' : 'WARN') : 'WARN',
      usesTs
        ? '.agents/hooks.json valid (agent-hook-guard.ts)'
        : '.agents/hooks.json valid (update command to agent-hook-guard.ts)',
    );
  } catch (err) {
    check('Swarm hooks (.agents)', 'FAIL', `invalid JSON: ${err instanceof Error ? err.message : String(err)}`);
  }
} else {
  check('Swarm hooks (.agents)', 'WARN', '.agents/hooks.json missing');
}

// 12. QA Red-Team Arm & Bug Bounty Leaderboard
const bountiesPath = path.join(rootDir, 'qa', 'bounties.json');
const leaderboardPath = path.join(rootDir, 'qa', 'LEADERBOARD.md');
if (fs.existsSync(hierarchyPath)) {
  const h = JSON.parse(fs.readFileSync(hierarchyPath, 'utf8')) as Hierarchy;
  const qaSpecs = Object.values(h.roles || {}).filter(
    (r) => r.department === 'qa' && r.tier === 'specialist',
  );
  const qaReady =
    Boolean(h.roles?.['qa-manager']) &&
    qaSpecs.length >= 5 &&
    fs.existsSync(bountiesPath) &&
    fs.existsSync(leaderboardPath);
  check(
    'QA Red-Team Arm',
    qaReady ? 'PASS' : 'WARN',
    `qa-manager=${Boolean(h.roles?.['qa-manager'])}, ${qaSpecs.length} red-team hunter(s), ledger=${fs.existsSync(bountiesPath)}, leaderboard=${fs.existsSync(leaderboardPath)}`,
  );
}

// 13. Art Critic Arm (6th dept, 5 critics, two-way firewall, rankings)
const criticsDir = path.join(rootDir, 'critics');
const criticsCharter = path.join(criticsDir, 'CRITIC_CHARTER.md');
const criticsSchema = path.join(criticsDir, 'critique_report.schema.json');
const criticsRankings = path.join(criticsDir, 'rankings.json');
const criticsBoard = path.join(criticsDir, 'RANKINGS.md');
if (fs.existsSync(hierarchyPath)) {
  const h = JSON.parse(fs.readFileSync(hierarchyPath, 'utf8')) as Hierarchy;
  const roles = h.roles || {};
  const criticSpecs = Object.values(roles).filter(
    (r) => r.department === 'art-critic' && r.tier === 'specialist' && r.division !== 'gameplay',
  );
  const gameCriticSpecs = Object.values(roles).filter(
    (r) => r.department === 'art-critic' && r.tier === 'specialist' && r.division === 'gameplay',
  );
  const criticForbidden = ['src/', 'crates/', 'assets/', 'styles/', 'docs/art/'];
  const productionRoles = [
    'art-manager',
    'art-background',
    'art-models',
    'art-vfx',
    'coding-manager',
    'code-engine',
    'code-gameplay',
    'code-ui',
  ];
  const firewallOk = Object.entries(roles).every(([id, cfg]) => {
    const owns = cfg.owns || [];
    if (cfg.department === 'art-critic') {
      return owns.every(
        (p) => !criticForbidden.some((f) => p.startsWith(f)) && p !== 'docs/art' && p !== 'index.html',
      );
    }
    if (cfg.department === 'art' || cfg.department === 'coding' || productionRoles.includes(id)) {
      return owns.every((p) => p !== 'critics' && !p.startsWith('critics/'));
    }
    return true;
  });
  const criticsReady =
    Boolean(roles['critic-manager']) &&
    criticSpecs.length >= 5 &&
    firewallOk &&
    fs.existsSync(criticsCharter) &&
    fs.existsSync(criticsSchema) &&
    fs.existsSync(criticsRankings) &&
    fs.existsSync(criticsBoard);
  check(
    'Art Critic Arm',
    criticsReady ? 'PASS' : 'WARN',
    `6th dept, critic-manager=${Boolean(roles['critic-manager'])}, ${criticSpecs.length} critic(s), two-way firewall=${firewallOk ? 'ok' : 'broken'}, rankings=${fs.existsSync(criticsRankings) && fs.existsSync(criticsBoard)}`,
  );

  // 14. Gameplay Critic Division (5 gameplay critics, two-way firewall, rankings)
  const gameCharter = path.join(criticsDir, 'GAMEPLAY_CRITIC_CHARTER.md');
  const gameSchema = path.join(criticsDir, 'gameplay_report.schema.json');
  const gameRankings = path.join(criticsDir, 'gameplay_rankings.json');
  const gameBoard = path.join(criticsDir, 'GAMEPLAY_RANKINGS.md');
  const gameReady =
    Boolean(roles['critic-manager']) &&
    gameCriticSpecs.length >= 5 &&
    firewallOk &&
    fs.existsSync(gameCharter) &&
    fs.existsSync(gameSchema) &&
    fs.existsSync(gameRankings) &&
    fs.existsSync(gameBoard);
  check(
    'Gameplay Critic Div',
    gameReady ? 'PASS' : 'WARN',
    `${gameCriticSpecs.length} gameplay critic(s), two-way firewall=${firewallOk ? 'ok' : 'broken'}, rankings=${fs.existsSync(gameRankings) && fs.existsSync(gameBoard)}`,
  );
}

console.log('Cairnfall — Preflight Doctor');
console.log('----------------------------');
for (const r of results) {
  console.log(`[${r.status.padEnd(4)}] ${r.label.padEnd(23)} ${r.detail}`);
}

const hasFail = results.some((r) => r.status === 'FAIL');
process.exit(hasFail ? 1 : 0);
