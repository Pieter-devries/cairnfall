#!/usr/bin/env node
/**
 * Cheap read-only Research Arm scout launcher for Cairnfall Studio.
 * Invokes `agy` with --mode plan --sandbox --model gemini-4-hydrogen-medium --effort low
 * and enforces docs/research/scout_report.schema.json output.
 * Owned by @coding-manager.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

interface RoleConfig {
  readOnly?: boolean;
  model?: string;
  effort?: string;
  executionMode?: string;
}

interface Hierarchy {
  roles?: Record<string, RoleConfig>;
}

interface CliOpts {
  role: string | null;
  prompt: string | null;
  timeout: string;
  dryRun: boolean;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const hierarchy = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'org', 'hierarchy.json'), 'utf8'),
) as Hierarchy;
const schemaPath = path.join(rootDir, 'docs', 'research', 'scout_report.schema.json');

function parseArgs(argv: string[]): CliOpts {
  const opts: CliOpts = { role: null, prompt: null, timeout: '60s', dryRun: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--role') {
      opts.role = argv[++i] || null;
    } else if (a === '--prompt') {
      opts.prompt = argv[++i] || null;
    } else if (a === '--timeout') {
      opts.timeout = argv[++i] || '60s';
    } else if (a === '--dry-run') {
      opts.dryRun = true;
    } else {
      throw new Error(`Unknown flag: ${a}`);
    }
  }
  return opts;
}

function findAgyBinary(): string {
  const localAgy = path.join(os.homedir(), '.local', 'bin', 'agy');
  if (fs.existsSync(localAgy)) return localAgy;
  return 'agy';
}

let opts: CliOpts;
try {
  opts = parseArgs(process.argv.slice(2));
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
}

if (!opts.role || !opts.prompt) {
  console.error(
    'Usage: node scripts/research-scout.ts --role <research-*> --prompt "<question>" [--timeout 60s] [--dry-run]',
  );
  process.exit(1);
}

const roleCfg = (hierarchy.roles || {})[opts.role];
if (!roleCfg) {
  console.error(`Unknown role '${opts.role}'. Check org/hierarchy.json.`);
  process.exit(1);
}
if (roleCfg.readOnly !== true) {
  console.error(
    `Refusing to launch '${opts.role}': only readOnly: true Research Arm specialists are allowed.`,
  );
  process.exit(1);
}

const model = roleCfg.model || 'gemini-4-hydrogen-medium';
const effort = roleCfg.effort || 'low';
const mode = roleCfg.executionMode || 'plan';
const agyBin = findAgyBinary();

const fullPrompt = `[Cairnfall Research Scout: ${opts.role}] Strictly read-only. Return JSON matching the provided schema.\n\nQuestion: ${opts.prompt}`;

// Note: all flags MUST precede --print=<prompt> because --print consumes the next token.
const args: string[] = [
  '--mode', mode,
  '--sandbox',
  '--model', model,
  '--effort', effort,
  '--disable-slash-commands',
  '--output-format', 'json',
  '--json-schema', schemaPath,
  '--print-timeout', opts.timeout,
  `--print=${fullPrompt}`,
];

if (opts.dryRun) {
  console.log(JSON.stringify({ binary: agyBin, role: opts.role, args }, null, 2));
  process.exit(0);
}

const res = spawnSync(agyBin, args, {
  cwd: rootDir,
  stdio: 'inherit',
});

if (res.error) {
  console.error(
    JSON.stringify({
      topic: opts.prompt,
      role: opts.role,
      status: 'not_run',
      findings: [],
      ideas_to_steal: [],
      open_gaps: [
        `Failed to launch agy (${agyBin}): ${res.error.message}. Fallback: ollama:gemma4.`,
      ],
    }),
  );
  process.exit(1);
}

process.exit(res.status ?? 1);
