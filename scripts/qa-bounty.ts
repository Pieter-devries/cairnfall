#!/usr/bin/env node
/**
 * Adversarial QA Bug Bounty & Leaderboard CLI for Cairnfall Studio.
 * Owned by @coding-manager; ledger/leaderboard artifacts owned by @qa-manager.
 *
 * Subcommands:
 *   submit      --hunter <qa-*> --severity <S0|S1|S2|S3> --title "..." --target "..." [--repro "..."] [--tags "a,b"] [--notes "..."]
 *   triage      --id <BUG-001> --status <confirmed|fixed|duplicate|invalid> [--tags "a,b"] [--notes "..."]
 *   leaderboard
 *   verify
 *
 * Global flags (for isolated testing):
 *   --ledger <path>       (default: qa/bounties.json)
 *   --leaderboard <path>  (default: qa/LEADERBOARD.md)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

type Severity = 'S0' | 'S1' | 'S2' | 'S3';
type BountyStatus = 'submitted' | 'confirmed' | 'fixed' | 'duplicate' | 'invalid';

interface RoleConfig {
  department?: string;
  tier?: string;
  title?: string;
}

interface Hierarchy {
  roles?: Record<string, RoleConfig>;
}

interface BountyEntry {
  id: string;
  hunter: string;
  severity: Severity;
  status: BountyStatus;
  title: string;
  target: string;
  repro: string;
  tags: string[];
  points: number;
  createdAt: string;
  triagedAt: string | null;
  notes: string;
}

interface BountyLedger {
  version: string;
  season: number;
  scoring: {
    severity: Record<string, number>;
    bonuses: Record<string, number>;
    penalties: Record<string, number>;
  };
  bounties: BountyEntry[];
}

interface HunterStats {
  id: string;
  title: string;
  points: number;
  S0: number;
  S1: number;
  S2: number;
  S3: number;
  confirmed: number;
  fixed: number;
  invalid: number;
  duplicate: number;
  submitted: number;
}

type CliFlags = Record<string, string | boolean>;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const hierarchy = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'org', 'hierarchy.json'), 'utf8'),
) as Hierarchy;

export const SEVERITY_POINTS: Readonly<Record<Severity, number>> = Object.freeze({
  S0: 1000,
  S1: 500,
  S2: 200,
  S3: 50,
});
export const BONUS_POINTS: Readonly<Record<string, number>> = Object.freeze({
  'first-blood': 100,
  'poc-test': 150,
  'lockstep-diff': 200,
  'cross-dept': 100,
});
export const PENALTY_POINTS: Readonly<Record<string, number>> = Object.freeze({
  invalid: -50,
  'scope-violation': -200,
});
const VALID_STATUSES = new Set<string>(['submitted', 'confirmed', 'fixed', 'duplicate', 'invalid']);

function getQaSpecialists(): Array<{ id: string; title: string }> {
  return Object.entries(hierarchy.roles || {})
    .filter(([, cfg]) => cfg.department === 'qa' && cfg.tier === 'specialist')
    .map(([id, cfg]) => ({ id, title: cfg.title || id }));
}

export function computeBountyPoints(entry: Partial<BountyEntry>): number {
  const tags = Array.isArray(entry.tags) ? entry.tags : [];
  if (entry.status === 'invalid') {
    return tags.includes('scope-violation') ? PENALTY_POINTS['scope-violation'] : PENALTY_POINTS.invalid;
  }
  if (entry.status === 'duplicate' || entry.status === 'submitted') {
    return 0;
  }
  if (entry.status === 'confirmed' || entry.status === 'fixed') {
    if (!entry.repro || !String(entry.repro).trim()) {
      throw new Error(`Bounty ${entry.id || '(new)'} cannot be '${entry.status}' without a non-empty repro.`);
    }
    const base = SEVERITY_POINTS[entry.severity as Severity];
    if (typeof base !== 'number') {
      throw new Error(`Invalid severity '${entry.severity}'`);
    }
    let bonus = 0;
    for (const tag of new Set(tags)) {
      if (Object.prototype.hasOwnProperty.call(BONUS_POINTS, tag)) {
        bonus += BONUS_POINTS[tag];
      }
    }
    return base + bonus;
  }
  throw new Error(`Invalid status '${entry.status}'`);
}

function rankTitle(points: number, confirmedCount: number): string {
  if (points >= 2500) return 'Apex Breaker';
  if (points >= 1200) return 'Cairn Shatterer';
  if (points >= 500) return 'Exploit Hunter';
  if (confirmedCount > 0) return 'First Blood';
  if (points < 0) return 'Penalized';
  return 'Unblooded';
}

function parseCli(argv: string[]): { cmd: string | undefined; flags: CliFlags } {
  const cmd = argv[0];
  const flags: CliFlags = {};
  for (let i = 1; i < argv.length; i += 1) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const val = argv[i + 1];
      if (val === undefined || val.startsWith('--')) {
        flags[key] = true;
      } else {
        flags[key] = val;
        i += 1;
      }
    } else {
      throw new Error(`Unexpected positional argument: ${token}`);
    }
  }
  return { cmd, flags };
}

function loadLedger(ledgerPath: string): BountyLedger {
  if (!fs.existsSync(ledgerPath)) {
    return {
      version: '1.0.0',
      season: 1,
      scoring: {
        severity: { ...SEVERITY_POINTS },
        bonuses: { ...BONUS_POINTS },
        penalties: { ...PENALTY_POINTS },
      },
      bounties: [],
    };
  }
  return JSON.parse(fs.readFileSync(ledgerPath, 'utf8')) as BountyLedger;
}

function saveLedger(ledgerPath: string, ledger: BountyLedger): void {
  fs.mkdirSync(path.dirname(ledgerPath), { recursive: true });
  fs.writeFileSync(ledgerPath, `${JSON.stringify(ledger, null, 2)}\n`);
}

function parseTags(raw: string | boolean | undefined): string[] {
  if (!raw || typeof raw !== 'string') return [];
  return [...new Set(raw.split(',').map((s) => s.trim()).filter(Boolean))];
}

function generateLeaderboard(ledger: BountyLedger, leaderboardPath: string): HunterStats[] {
  const specialists = getQaSpecialists();
  const stats = new Map<string, HunterStats>();
  for (const s of specialists) {
    stats.set(s.id, {
      id: s.id,
      title: s.title,
      points: 0,
      S0: 0,
      S1: 0,
      S2: 0,
      S3: 0,
      confirmed: 0,
      fixed: 0,
      invalid: 0,
      duplicate: 0,
      submitted: 0,
    });
  }

  for (const b of ledger.bounties || []) {
    let row = stats.get(b.hunter);
    if (!row) {
      row = {
        id: b.hunter,
        title: b.hunter,
        points: 0,
        S0: 0,
        S1: 0,
        S2: 0,
        S3: 0,
        confirmed: 0,
        fixed: 0,
        invalid: 0,
        duplicate: 0,
        submitted: 0,
      };
      stats.set(b.hunter, row);
    }
    const pts = computeBountyPoints(b);
    row.points += pts;
    if (b.status === 'confirmed' || b.status === 'fixed') {
      row[b.severity] += 1;
      row[b.status] += 1;
    } else if (b.status === 'invalid') {
      row.invalid += 1;
    } else if (b.status === 'duplicate') {
      row.duplicate += 1;
    } else {
      row.submitted += 1;
    }
  }

  const ranked = [...stats.values()].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.S0 !== a.S0) return b.S0 - a.S0;
    if (b.S1 !== a.S1) return b.S1 - a.S1;
    return a.id.localeCompare(b.id);
  });

  const lines: string[] = [
    `# Cairnfall — Adversarial QA Bug Bounty Leaderboard (Season ${ledger.season || 1})`,
    '',
    'Generated automatically by `npm run qa:leaderboard` from `qa/bounties.json`. Owned by `@qa-manager`.',
    '',
    '| Rank | Hunter | Title | Points | S0 | S1 | S2 | S3 | Confirmed/Fixed | Invalid | Hit Rate |',
    '| ---: | :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  ];

  ranked.forEach((r, i) => {
    const validHits = r.confirmed + r.fixed;
    const judged = validHits + r.invalid + r.duplicate;
    const hitRate = judged > 0 ? `${Math.round((validHits / judged) * 100)}%` : '—';
    const badge = rankTitle(r.points, validHits);
    lines.push(
      `| #${i + 1} | \`@${r.id}\` | ${badge} | **${r.points}** | ${r.S0} | ${r.S1} | ${r.S2} | ${r.S3} | ${validHits} | ${r.invalid} | ${hitRate} |`,
    );
  });

  lines.push('', '## Recent Bounties', '');
  if (!ledger.bounties || ledger.bounties.length === 0) {
    lines.push('_No bounties filed yet in Season 1. Red-team hunters: start breaking things._');
  } else {
    lines.push('| ID | Hunter | Sev | Status | Points | Title | Target | Repro |');
    lines.push('| :--- | :--- | :---: | :--- | ---: | :--- | :--- | :--- |');
    for (const b of [...ledger.bounties].reverse()) {
      lines.push(
        `| ${b.id} | \`@${b.hunter}\` | ${b.severity} | ${b.status} | ${b.points} | ${b.title} | \`${b.target}\` | \`${b.repro || '—'}\` |`,
      );
    }
  }
  lines.push('');

  fs.mkdirSync(path.dirname(leaderboardPath), { recursive: true });
  fs.writeFileSync(leaderboardPath, `${lines.join('\n')}`);
  return ranked;
}

function verifyLedger(ledger: BountyLedger): string[] {
  const validHunters = new Set(getQaSpecialists().map((s) => s.id));
  const errors: string[] = [];
  const seenIds = new Set<string>();

  if (!Array.isArray(ledger.bounties)) {
    errors.push('Ledger missing bounties array');
    return errors;
  }

  for (const b of ledger.bounties) {
    if (!/^BUG-\d{3,}$/.test(b.id || '')) {
      errors.push(`Invalid bounty ID: ${b.id}`);
    } else if (seenIds.has(b.id)) {
      errors.push(`Duplicate bounty ID: ${b.id}`);
    }
    seenIds.add(b.id);

    if (!validHunters.has(b.hunter)) {
      errors.push(`${b.id}: hunter '${b.hunter}' is not a valid QA specialist in org/hierarchy.json`);
    }
    if (!Object.prototype.hasOwnProperty.call(SEVERITY_POINTS, b.severity)) {
      errors.push(`${b.id}: invalid severity '${b.severity}'`);
    }
    if (!VALID_STATUSES.has(b.status)) {
      errors.push(`${b.id}: invalid status '${b.status}'`);
    }
    try {
      const expected = computeBountyPoints(b);
      if (b.points !== expected) {
        errors.push(`${b.id}: stored points (${b.points}) != expected (${expected})`);
      }
    } catch (err) {
      errors.push(`${b.id}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return errors;
}

function main(): void {
  let parsed: { cmd: string | undefined; flags: CliFlags };
  try {
    parsed = parseCli(process.argv.slice(2));
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }

  const { cmd, flags } = parsed;
  const ledgerPath = typeof flags.ledger === 'string'
    ? path.resolve(rootDir, flags.ledger)
    : path.join(rootDir, 'qa', 'bounties.json');
  const leaderboardPath = typeof flags.leaderboard === 'string'
    ? path.resolve(rootDir, flags.leaderboard)
    : path.join(rootDir, 'qa', 'LEADERBOARD.md');

  const validHunters = new Set(getQaSpecialists().map((s) => s.id));

  if (cmd === 'submit') {
    const hunter = typeof flags.hunter === 'string' ? flags.hunter : '';
    const severity = typeof flags.severity === 'string' ? flags.severity : '';
    const title = typeof flags.title === 'string' ? flags.title : '';
    const target = typeof flags.target === 'string' ? flags.target : '';
    if (!hunter || !severity || !title || !target) {
      console.error(
        'Usage: qa-bounty submit --hunter <qa-*> --severity <S0|S1|S2|S3> --title "..." --target "..." [--repro "..."] [--tags "a,b"] [--notes "..."]',
      );
      process.exit(1);
    }
    if (!validHunters.has(hunter)) {
      console.error(`Invalid QA hunter '${hunter}'. Allowed: ${[...validHunters].join(', ')}`);
      process.exit(1);
    }
    if (!Object.prototype.hasOwnProperty.call(SEVERITY_POINTS, severity)) {
      console.error(`Invalid severity '${severity}'. Allowed: S0, S1, S2, S3`);
      process.exit(1);
    }
    const ledger = loadLedger(ledgerPath);
    const nextNum = ledger.bounties.reduce((max, b) => {
      const m = /^BUG-(\d+)$/.exec(b.id || '');
      return m ? Math.max(max, Number(m[1])) : max;
    }, 0) + 1;
    const id = `BUG-${String(nextNum).padStart(3, '0')}`;
    const entry: BountyEntry = {
      id,
      hunter,
      severity: severity as Severity,
      status: 'submitted',
      title,
      target,
      repro: typeof flags.repro === 'string' ? flags.repro : '',
      tags: parseTags(flags.tags),
      points: 0,
      createdAt: new Date().toISOString(),
      triagedAt: null,
      notes: typeof flags.notes === 'string' ? flags.notes : '',
    };
    ledger.bounties.push(entry);
    saveLedger(ledgerPath, ledger);
    console.log(`Submitted ${id} by @${hunter} (${severity}): ${entry.title}`);
    return;
  }

  if (cmd === 'triage') {
    const id = typeof flags.id === 'string' ? flags.id : '';
    const status = typeof flags.status === 'string' ? flags.status : '';
    if (!id || !status) {
      console.error(
        'Usage: qa-bounty triage --id <BUG-001> --status <confirmed|fixed|duplicate|invalid> [--tags "a,b"] [--notes "..."]',
      );
      process.exit(1);
    }
    if (!VALID_STATUSES.has(status) || status === 'submitted') {
      console.error(`Invalid triage status '${status}'. Allowed: confirmed, fixed, duplicate, invalid`);
      process.exit(1);
    }
    const ledger = loadLedger(ledgerPath);
    const entry = ledger.bounties.find((b) => b.id === id);
    if (!entry) {
      console.error(`Bounty '${id}' not found.`);
      process.exit(1);
    }
    const mergedTags = flags.tags
      ? [...new Set([...(entry.tags || []), ...parseTags(flags.tags)])]
      : entry.tags || [];
    const candidate: BountyEntry = { ...entry, status: status as BountyStatus, tags: mergedTags };
    let pts: number;
    try {
      pts = computeBountyPoints(candidate);
    } catch (err) {
      console.error(`Triage rejected: ${err instanceof Error ? err.message : String(err)}`);
      process.exit(1);
    }
    entry.status = status as BountyStatus;
    entry.tags = mergedTags;
    entry.points = pts;
    entry.triagedAt = new Date().toISOString();
    if (typeof flags.notes === 'string') entry.notes = flags.notes;
    saveLedger(ledgerPath, ledger);
    generateLeaderboard(ledger, leaderboardPath);
    console.log(`Triaged ${id} -> ${status} (${pts >= 0 ? `+${pts}` : pts} pts for @${entry.hunter})`);
    return;
  }

  if (cmd === 'leaderboard') {
    const ledger = loadLedger(ledgerPath);
    const ranked = generateLeaderboard(ledger, leaderboardPath);
    console.log(`QA Leaderboard updated -> ${path.relative(rootDir, leaderboardPath)}`);
    ranked.forEach((r, i) => {
      console.log(
        `  #${i + 1} @${r.id.padEnd(22)} ${String(r.points).padStart(5)} pts  (S0:${r.S0} S1:${r.S1} S2:${r.S2} S3:${r.S3} inv:${r.invalid})`,
      );
    });
    return;
  }

  if (cmd === 'verify') {
    const ledger = loadLedger(ledgerPath);
    const errors = verifyLedger(ledger);
    if (errors.length > 0) {
      console.error(`QA bounty ledger verification FAILED (${errors.length} issue(s)):`);
      for (const e of errors) console.error(`  - ${e}`);
      process.exit(1);
    }
    console.log(`QA bounty ledger verification PASSED: ${ledger.bounties.length} bounty record(s) verified.`);
    return;
  }

  console.error('Usage: node scripts/qa-bounty.ts <submit|triage|leaderboard|verify> [flags]');
  process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
