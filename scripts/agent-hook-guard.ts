#!/usr/bin/env node
/**
 * Antigravity PreToolUse hook guard for Cairnfall Studio.
 * Enforces catastrophic-command safety, hard ZERO-JS gate (TypeScript-only repo),
 * read-only Research Arm locks, and per-role CODEOWNERS file boundaries during /swarm execution.
 * Owned by @coding-manager.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

interface RoleConfig {
  department?: string;
  readOnly?: boolean;
  owns?: string[];
  manages?: string[];
}

interface Hierarchy {
  roles?: Record<string, RoleConfig>;
}

interface HookPayload {
  conversationId?: string;
  cwd?: string;
  toolCall?: {
    name?: string;
    args?: Record<string, unknown>;
  };
}

interface MemberRecord {
  conversationId?: string;
  conversation_id?: string;
  id?: string;
  name?: string;
  role?: string;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const hierarchyPath = path.join(repoRoot, 'org', 'hierarchy.json');

const WRITE_TOOLS = new Set([
  'write_file',
  'edit_file',
  'create_file',
  'replace_file_content',
  'multi_replace_file_content',
]);

const FORBIDDEN_JS_EXT_RX = /\.(?:js|mjs|cjs)$/i;
const ALLOWED_JS_PREFIXES = ['dist/', 'node_modules/', 'target/', '.git/'];

const CRITIC_FORBIDDEN_PREFIXES = ['src/', 'crates/', 'assets/', 'styles/', 'docs/art/'];
const CRITIC_FORBIDDEN_EXACT = new Set(['index.html', 'docs/art']);
const PRODUCTION_ROLES = new Set([
  'art-manager',
  'art-background',
  'art-models',
  'art-vfx',
  'coding-manager',
  'code-engine',
  'code-gameplay',
  'code-ui',
]);

const CATASTROPHIC_CMD_PATTERNS: ReadonlyArray<{ rx: RegExp; reason: string }> = [
  {
    rx: /\brm\s+(-[a-zA-Z]*r[a-zA-Z]*f|-[a-zA-Z]*f[a-zA-Z]*r|--recursive\s+--force)\s+(\/($|\s)|~($|\s)|\$HOME($|\s))/,
    reason: 'Destructive rm -rf targeting root or home directory is blocked.',
  },
  {
    rx: /\bgit\s+push\b[^\n]*(?:--force(?:-with-lease)?|\s-f\b)[^\n]*\b(?:main|master)\b/,
    reason: 'Force-pushing to main/master is blocked.',
  },
  {
    rx: /\bgit\s+push\b[^\n]*\b(?:main|master)\b[^\n]*(?:--force(?:-with-lease)?|\s-f\b)/,
    reason: 'Force-pushing to main/master is blocked.',
  },
  { rx: /\bmkfs(\.[a-z0-9]+)?\b/, reason: 'Filesystem formatting command (mkfs) is blocked.' },
  { rx: /:\s*\(\s*\)\s*\{\s*:\s*\|\s*:\s*&\s*\}\s*;\s*:/, reason: 'Fork bomb pattern is blocked.' },
];

const MUTATING_CMD_PATTERNS: readonly RegExp[] = [
  /(?:^|[\s;|&])(?:>>?|1>|2>|&>)\s*(?!\/dev\/null\b)\S+/,
  /\btee\b/,
  /\bsed\b[^\n]*\s-i\b/,
  /\b(?:mv|rm|cp|mkdir|rmdir|touch|chmod|chown)\b/,
  /\bgit\s+(?:add|commit|push|reset|checkout|merge|rebase|cherry-pick|clean|rm)\b/,
  /\bnpm\s+(?:install|i|uninstall|update|ci)\b/,
];

function respond(obj: { decision: 'allow' | 'deny'; reason?: string }): never {
  process.stdout.write(`${JSON.stringify(obj)}\n`);
  process.exit(0);
}

function globToRegex(pattern: string): RegExp {
  const escaped = pattern
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*\*/g, '__DOUBLE_STAR__')
    .replace(/\*/g, '[^/]*')
    .replace(/__DOUBLE_STAR__/g, '.*');
  return new RegExp(`^${escaped}$`);
}

function loadHierarchy(): Hierarchy {
  try {
    return JSON.parse(fs.readFileSync(hierarchyPath, 'utf8')) as Hierarchy;
  } catch {
    return { roles: {} };
  }
}

function getManagedRoleSet(rolesMap: Record<string, RoleConfig>, rootRoleId: string): Set<string> {
  const visited = new Set<string>();
  const stack: string[] = [rootRoleId];
  while (stack.length > 0) {
    const id = stack.pop();
    if (!id || visited.has(id) || !rolesMap[id]) continue;
    visited.add(id);
    for (const child of rolesMap[id].manages || []) {
      if (!visited.has(child)) stack.push(child);
    }
  }
  return visited;
}

function resolveSwarmRole(conversationId?: string): string | null {
  if (process.env.CAIRNFALL_AGENT_ROLE) {
    return process.env.CAIRNFALL_AGENT_ROLE.trim();
  }
  if (process.env.FROSTMAUL_AGENT_ROLE) {
    return process.env.FROSTMAUL_AGENT_ROLE.trim();
  }
  if (!conversationId) return null;
  const brainDir = path.join(os.homedir(), '.gemini', 'antigravity', 'brain');
  try {
    if (!fs.existsSync(brainDir)) return null;
    for (const entry of fs.readdirSync(brainDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const membersFile = path.join(
        brainDir,
        entry.name,
        '.system_generated',
        'swarm',
        'members.json',
      );
      if (!fs.existsSync(membersFile)) continue;
      try {
        const data = JSON.parse(fs.readFileSync(membersFile, 'utf8')) as
          | MemberRecord[]
          | { members?: MemberRecord[] | Record<string, MemberRecord> };
        const list: unknown[] = Array.isArray(data)
          ? data
          : Array.isArray(data.members)
            ? data.members
            : Object.values((data.members as Record<string, MemberRecord> | undefined) || data || {});
        for (const item of list) {
          if (!item || typeof item !== 'object') continue;
          const member = item as MemberRecord;
          const id = member.conversationId || member.conversation_id || member.id;
          if (id === conversationId) {
            return member.name || member.role || null;
          }
        }
      } catch {
        // Ignore malformed or concurrently written members.json
      }
    }
  } catch {
    return null;
  }
  return null;
}

function extractTargetPath(args: Record<string, unknown>): string | null {
  const candidate = args.Path ?? args.TargetFile ?? args.path ?? args.filePath;
  return typeof candidate === 'string' && candidate.trim() ? candidate : null;
}

function normalizeRelativeToRepo(targetPath: string, cwd?: string): string | null {
  const base = cwd || repoRoot;
  const abs = path.isAbsolute(targetPath) ? path.resolve(targetPath) : path.resolve(base, targetPath);
  const rel = path.relative(repoRoot, abs);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    return null; // Outside repo root
  }
  return rel.split(path.sep).join('/');
}

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function main(): Promise<void> {
  let payload: HookPayload;
  try {
    const raw = await readStdin();
    payload = raw.trim() ? (JSON.parse(raw) as HookPayload) : {};
  } catch {
    respond({ decision: 'allow' });
  }

  const toolCall = payload.toolCall || {};
  const toolName = String(toolCall.name || '');
  const args = toolCall.args || {};

  // 1. Always block catastrophic shell commands regardless of role
  if (toolName === 'run_command') {
    const cmd = String(args.CommandLine || args.command || '');
    for (const check of CATASTROPHIC_CMD_PATTERNS) {
      if (check.rx.test(cmd)) {
        respond({ decision: 'deny', reason: check.reason });
      }
    }
  }

  // 2. Hard ZERO-JS Gate: block creating/editing any .js/.mjs/.cjs outside dist/ & node_modules/
  if (WRITE_TOOLS.has(toolName)) {
    const rawTarget = extractTargetPath(args);
    if (rawTarget) {
      const rel = normalizeRelativeToRepo(rawTarget, payload.cwd);
      if (
        rel &&
        FORBIDDEN_JS_EXT_RX.test(rel) &&
        !ALLOWED_JS_PREFIXES.some((prefix) => rel.startsWith(prefix))
      ) {
        respond({
          decision: 'deny',
          reason: `ZERO-JS VIOLATION: '${rel}' cannot be created or edited. Write strict erasable TypeScript (.ts) instead (generated JS is permitted only inside dist/ or node_modules/).`,
        });
      }
    }
  }

  const roleName = resolveSwarmRole(payload.conversationId);
  if (!roleName) {
    respond({ decision: 'allow' });
  }

  const hierarchy = loadHierarchy();
  const rolesMap = hierarchy.roles || {};
  // Strip sharded suffix like research-td-mechanics-1 -> research-td-mechanics if present
  const canonicalRole = rolesMap[roleName] ? roleName : roleName.replace(/-\d+$/, '');
  const roleCfg = rolesMap[canonicalRole] || null;

  const isReadOnly =
    Boolean(roleCfg && roleCfg.readOnly === true) ||
    /^research-(?!manager$)/.test(canonicalRole) ||
    /^research-\d+$/.test(roleName);

  // 3. Enforce strict read-only lock on Research Arm leaf scouts
  if (isReadOnly) {
    if (WRITE_TOOLS.has(toolName)) {
      respond({
        decision: 'deny',
        reason: `Read-only Research Arm role '${roleName}' cannot call '${toolName}'. Return findings via structured JSON report to @research-manager.`,
      });
    }
    if (toolName === 'run_command') {
      const cmd = String(args.CommandLine || args.command || '');
      for (const rx of MUTATING_CMD_PATTERNS) {
        if (rx.test(cmd)) {
          respond({
            decision: 'deny',
            reason: `Read-only Research Arm role '${roleName}' cannot run mutating shell command: ${cmd.slice(0, 120)}`,
          });
        }
      }
    }
    respond({ decision: 'allow' });
  }

  // 4. Enforce per-role CODEOWNERS file ownership on write/edit tools
  if (
    roleCfg &&
    canonicalRole !== 'studio-director' &&
    canonicalRole !== 'coordinator' &&
    WRITE_TOOLS.has(toolName)
  ) {
    const rawTarget = extractTargetPath(args);
    if (rawTarget) {
      const rel = normalizeRelativeToRepo(rawTarget, payload.cwd);
      if (rel) {
        // Hard Two-Way Firewall between art-critic (all 10 critics) and art/coding production code
        const isCriticRole =
          Boolean(roleCfg && roleCfg.department === 'art-critic') || /^critic-/.test(canonicalRole);
        const isProductionRole =
          Boolean(roleCfg && (roleCfg.department === 'art' || roleCfg.department === 'coding')) ||
          PRODUCTION_ROLES.has(canonicalRole);

        if (
          isCriticRole &&
          (CRITIC_FORBIDDEN_EXACT.has(rel) || CRITIC_FORBIDDEN_PREFIXES.some((p) => rel.startsWith(p)))
        ) {
          respond({
            decision: 'deny',
            reason: `Critic firewall violation: role '${canonicalRole}' cannot modify production or art-direction path '${rel}'.`,
          });
        }

        if (isProductionRole && (rel === 'critics' || rel.startsWith('critics/'))) {
          respond({
            decision: 'deny',
            reason: `Critic firewall violation: production role '${canonicalRole}' cannot modify critic path '${rel}'.`,
          });
        }

        const allowedRoles = getManagedRoleSet(rolesMap, canonicalRole);
        const roleEntries = Object.entries(rolesMap).map(([id, cfg]) => ({
          roleId: id,
          ownRegexes: (cfg.owns || []).map(globToRegex),
        }));
        const actualOwners = roleEntries
          .filter((r) => r.ownRegexes.some((rx) => rx.test(rel)))
          .map((r) => r.roleId);
        const permitted = actualOwners.some((id) => allowedRoles.has(id));
        if (!permitted) {
          const ownerLabel = actualOwners.length > 0 ? actualOwners.join(', ') : 'unowned';
          respond({
            decision: 'deny',
            reason: `Hierarchy violation: role '${canonicalRole}' cannot modify '${rel}' (owned by: ${ownerLabel}).`,
          });
        }
      }
    }
  }

  respond({ decision: 'allow' });
}

main();
