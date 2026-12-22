#!/usr/bin/env node
/**
 * Strict Department Hierarchy, Boundary & ZERO-JS Enforcer for Cairnfall Studio.
 * Validates org/hierarchy.json tree integrity, read-only Research Arm invariants,
 * file ownership, hard ZERO-JS gate (.js/.mjs/.cjs forbidden outside dist/ & node_modules/),
 * TypeScript import boundaries, forbiddenGlobals, Sculta->GLB parity,
 * and optional --diff-role <roleId> git diff checks for /swarm merges.
 * Owned by @coding-manager.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

interface RoleConfig {
  department?: string;
  tier?: string;
  division?: string;
  reportsTo?: string | null;
  manages?: string[];
  owns?: string[];
  allowedImports?: string[];
  forbiddenGlobals?: string[];
  readOnly?: boolean;
  executionMode?: string;
  sandbox?: boolean;
}

interface Hierarchy {
  root?: string;
  roles?: Record<string, RoleConfig>;
}

interface RoleEntry extends RoleConfig {
  roleId: string;
  ownRegexes: RegExp[];
  importRegexes: RegExp[];
}

interface CliOpts {
  diffRole: string | null;
  base: string | null;
  staged: boolean;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const hierarchy = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'org', 'hierarchy.json'), 'utf8'),
) as Hierarchy;

function globToRegex(pattern: string): RegExp {
  const escaped = pattern
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '__DOUBLE_STAR__')
    .replace(/\*/g, '[^/]*')
    .replace(/__DOUBLE_STAR__/g, '.*');
  return new RegExp(`^${escaped}$`);
}

function walkFiles(dir: string, relBase = ''): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (
      entry.name === 'node_modules' ||
      entry.name === 'target' ||
      entry.name === '.git' ||
      entry.name === 'dist'
    ) {
      continue;
    }
    const full = path.join(dir, entry.name);
    const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
    if (rel === 'docs/research/cache' || rel.startsWith('docs/research/cache/')) {
      continue;
    }
    if (entry.isDirectory()) {
      out.push(...walkFiles(full, rel));
    } else {
      out.push(rel);
    }
  }
  return out;
}

const rolesMap: Record<string, RoleConfig> = hierarchy.roles || {};
const roleEntries: RoleEntry[] = Object.entries(rolesMap).map(([roleId, cfg]) => ({
  roleId,
  ...cfg,
  ownRegexes: (cfg.owns || []).map(globToRegex),
  importRegexes: (cfg.allowedImports || []).map(globToRegex),
}));

function findOwners(relPath: string): RoleEntry[] {
  return roleEntries.filter((r) => r.ownRegexes.some((rx) => rx.test(relPath)));
}

function getManagedRoleSet(roles: Record<string, RoleConfig>, rootRoleId: string): Set<string> {
  const visited = new Set<string>();
  const stack: string[] = [rootRoleId];
  while (stack.length > 0) {
    const id = stack.pop();
    if (!id || visited.has(id) || !roles[id]) continue;
    visited.add(id);
    for (const child of roles[id].manages || []) {
      if (!visited.has(child)) stack.push(child);
    }
  }
  return visited;
}

function parseArgs(argv: string[]): CliOpts {
  const opts: CliOpts = { diffRole: null, base: null, staged: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--diff-role') {
      opts.diffRole = argv[++i] || null;
    } else if (a === '--base') {
      opts.base = argv[++i] || null;
    } else if (a === '--staged') {
      opts.staged = true;
    } else {
      throw new Error(`Unknown flag: ${a}`);
    }
  }
  return opts;
}

const OWNED_PREFIXES = [
  'src/',
  'crates/',
  'docs/',
  '.agents/',
  'scripts/',
  'tests/',
  'org/',
  'styles/',
  'qa/',
  'critics/',
];

const FORBIDDEN_JS_EXT_RX = /\.(?:js|mjs|cjs)$/i;

const errors: string[] = [];

// 0. Validate org tree integrity & Research Arm read-only invariants
const rootId = hierarchy.root;
if (!rootId || !rolesMap[rootId]) {
  errors.push(`INVALID ORG ROOT: '${rootId}' not found in roles`);
}

for (const [roleId, cfg] of Object.entries(rolesMap)) {
  if (roleId !== rootId) {
    if (!cfg.reportsTo || !rolesMap[cfg.reportsTo]) {
      errors.push(`INVALID REPORTS_TO: '${roleId}' reportsTo '${cfg.reportsTo}' which does not exist`);
    }
  } else if (cfg.reportsTo !== null && cfg.reportsTo !== undefined) {
    errors.push(`INVALID ROOT REPORTS_TO: root '${roleId}' must have reportsTo: null`);
  }

  for (const childId of cfg.manages || []) {
    if (!rolesMap[childId]) {
      errors.push(`INVALID MANAGES TARGET: '${roleId}' manages unknown role '${childId}'`);
    } else if (rolesMap[childId].reportsTo !== roleId) {
      errors.push(
        `ORG MISMATCH: '${roleId}' manages '${childId}', but '${childId}.reportsTo' is '${rolesMap[childId].reportsTo}'`,
      );
    }
  }

  // Detect cycles via reportsTo chain
  const seen = new Set([roleId]);
  let cur = cfg.reportsTo || null;
  while (cur) {
    if (seen.has(cur)) {
      errors.push(`ORG CYCLE DETECTED involving '${roleId}' and '${cur}'`);
      break;
    }
    seen.add(cur);
    cur = rolesMap[cur]?.reportsTo || null;
  }

  // Research Arm / read-only invariants
  if (cfg.readOnly === true) {
    if ((cfg.owns || []).length !== 0) {
      errors.push(`READ-ONLY VIOLATION: '${roleId}' has readOnly: true but non-empty owns`);
    }
    if (cfg.executionMode !== 'plan') {
      errors.push(`READ-ONLY VIOLATION: '${roleId}' must set executionMode: "plan"`);
    }
    if (cfg.sandbox !== true) {
      errors.push(`READ-ONLY VIOLATION: '${roleId}' must set sandbox: true`);
    }
  }

  // QA Separation-of-Powers invariant: QA roles must never own production code or assets
  if (cfg.department === 'qa') {
    for (const pattern of cfg.owns || []) {
      if (
        pattern.startsWith('src/') ||
        pattern.startsWith('crates/') ||
        pattern.startsWith('assets/') ||
        pattern.startsWith('styles/') ||
        pattern === 'index.html'
      ) {
        errors.push(`QA SEPARATION VIOLATION: '${roleId}' cannot own production path '${pattern}'`);
      }
    }
  }

  // Two-way Art <-> Art-Critic Firewall invariant
  if (cfg.department === 'art-critic') {
    for (const pattern of cfg.owns || []) {
      if (
        pattern.startsWith('src/') ||
        pattern.startsWith('crates/') ||
        pattern.startsWith('assets/') ||
        pattern.startsWith('styles/') ||
        pattern.startsWith('docs/art/') ||
        pattern === 'docs/art' ||
        pattern === 'index.html'
      ) {
        errors.push(`ART-CRITIC FIREWALL VIOLATION: '${roleId}' cannot own forbidden path '${pattern}'`);
      }
    }
  }

  if (
    cfg.department === 'art' ||
    cfg.department === 'coding' ||
    [
      'art-manager',
      'art-background',
      'art-models',
      'art-vfx',
      'coding-manager',
      'code-engine',
      'code-gameplay',
      'code-ui',
    ].includes(roleId)
  ) {
    for (const pattern of cfg.owns || []) {
      if (pattern === 'critics' || pattern.startsWith('critics/')) {
        errors.push(`PRODUCTION FIREWALL VIOLATION: '${roleId}' cannot own critic path '${pattern}'`);
      }
    }
  }
}

// Optional --diff-role mode for /swarm merge gates
let opts: CliOpts;
try {
  opts = parseArgs(process.argv.slice(2));
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
}

if (opts.diffRole) {
  if (!rolesMap[opts.diffRole]) {
    console.error(`Unknown --diff-role: '${opts.diffRole}'`);
    process.exit(1);
  }
  const allowedRoles = getManagedRoleSet(rolesMap, opts.diffRole);
  const gitArgs = ['diff', '--name-only'];
  if (opts.staged) {
    gitArgs.push('--cached');
  } else if (opts.base) {
    gitArgs.push(`${opts.base}...HEAD`);
  }
  let changed: string[] = [];
  try {
    const out = execFileSync('git', gitArgs, { cwd: rootDir, encoding: 'utf8' });
    changed = out
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
  } catch (err) {
    console.error(
      `Failed to run git ${gitArgs.join(' ')}: ${err instanceof Error ? err.message : String(err)}`,
    );
    process.exit(1);
  }

  for (const rel of changed) {
    if (rel.startsWith('docs/research/cache/')) continue;
    const owners = findOwners(rel);
    if (owners.length === 0) {
      errors.push(`DIFF UNOWNED FILE (${opts.diffRole}): ${rel}`);
    } else if (!owners.some((o) => allowedRoles.has(o.roleId))) {
      errors.push(
        `DIFF SCOPE VIOLATION (${opts.diffRole}): ${rel} is owned by ${owners.map((o) => o.roleId).join(', ')}`,
      );
    }
  }

  if (errors.length > 0) {
    console.error(`Diff hierarchy check FAILED for '${opts.diffRole}' (${errors.length} issue(s)):`);
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  console.log(
    `Diff hierarchy check PASSED for '${opts.diffRole}': ${changed.length} changed file(s) within authorized scope.`,
  );
  process.exit(0);
}

const allFiles = walkFiles(rootDir);

// 0.5 HARD ZERO-JS GATE: fail if ANY .js/.mjs/.cjs exists outside node_modules/, dist/, target/, .git/
for (const rel of allFiles) {
  if (FORBIDDEN_JS_EXT_RX.test(rel)) {
    errors.push(`ZERO-JS VIOLATION: ${rel}`);
  }
}

// 1. Verify every tracked file in governed directories has exactly one owner
for (const rel of allFiles) {
  if (!OWNED_PREFIXES.some((prefix) => rel.startsWith(prefix))) continue;
  const owners = findOwners(rel);
  if (owners.length === 0) {
    errors.push(`UNOWNED FILE: ${rel}`);
  } else if (owners.length > 1) {
    errors.push(`AMBIGUOUS OWNERSHIP: ${rel} claimed by ${owners.map((o) => o.roleId).join(', ')}`);
  }
}

// 2. Verify ES module import boundaries & forbidden globals across src/**/*.ts
const importRegex = /\bimport\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]/g;
for (const rel of allFiles) {
  if (!rel.startsWith('src/') || !rel.endsWith('.ts')) continue;
  const owners = findOwners(rel);
  if (owners.length !== 1) continue;
  const owner = owners[0];
  const content = fs.readFileSync(path.join(rootDir, rel), 'utf8');
  const stripped = content.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*/g, '');

  importRegex.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = importRegex.exec(stripped)) !== null) {
    const spec = m[1];
    if (!spec.startsWith('.')) {
      const allowedBare = owner.importRegexes.some((rx) => rx.test(spec));
      if (!allowedBare) {
        errors.push(`EXTERNAL IMPORT FORBIDDEN (${owner.roleId}): ${rel} imports '${spec}'`);
      }
      continue;
    }
    const targetRel = path.posix.normalize(path.posix.join(path.posix.dirname(rel), spec));
    const allowed = rel.startsWith('src/shared/')
      ? targetRel.startsWith('src/shared/')
      : owner.importRegexes.some((rx) => rx.test(targetRel));
    if (!allowed) {
      errors.push(`BOUNDARY VIOLATION (${owner.roleId}): ${rel} -> ${targetRel} not allowed`);
    }
  }

  for (const glob of owner.forbiddenGlobals || []) {
    const rx = new RegExp(`\\b${glob}\\b`);
    if (rx.test(stripped)) {
      errors.push(`FORBIDDEN GLOBAL (${owner.roleId}): ${rel} references '${glob}'`);
    }
  }
}

// 3. Verify Sculta -> GLB asset pipeline parity
const scultaDir = path.join(rootDir, 'src', 'art', 'models', 'sculta');
const glbDir = path.join(rootDir, 'assets', 'models');
const scultaFiles = fs.readdirSync(scultaDir).filter((f) => f.endsWith('.sculta')).sort();
for (const sf of scultaFiles) {
  const stem = path.basename(sf, '.sculta');
  const glbPath = path.join(glbDir, `${stem}.glb`);
  if (!fs.existsSync(glbPath)) {
    errors.push(`MISSING COMPILED GLB: assets/models/${stem}.glb (from ${sf})`);
  }
}

if (errors.length > 0) {
  console.error(`Hierarchy verification FAILED (${errors.length} issue(s)):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

console.log(
  `Hierarchy verification PASSED: ${Object.keys(rolesMap).length} roles, ${allFiles.length} workspace files checked, 0 JS files, ${scultaFiles.length}/${scultaFiles.length} Sculta->GLB assets verified, 0 boundary violations.`,
);
