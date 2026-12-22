#!/usr/bin/env node
/**
 * Independent Gameplay Critic Judge, Rankings, and Loop CLI for Cairnfall Studio.
 * Enforces 100-pt fun/brutality/mazing/synergy/multiplayer rubric, anti-fluff
 * specificity, two-way Critic <-> Production firewall integrity, and Critic
 * Reputation Economy.
 * Owned by @coding-manager; critic artifacts owned by @critic-manager.
 *
 * Subcommands:
 *   submit  (--file <json> | inline flags) [--penalty <vague|duplicate>]
 *   rank
 *   verify
 *   judge   --system <id> --critic <role> [--evidence <ref>] [--round N] [--timeout 90s] [--dry-run] [--submit]
 *   loop    [--max-rounds <N>] [--target-score <S>] [--dry-run]
 *
 * Global flags (for isolated testing):
 *   --rankings <path>   (default: critics/gameplay_rankings.json)
 *   --report-md <path>  (default: critics/GAMEPLAY_RANKINGS.md)
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export type AxisName =
  | 'fun_addiction'
  | 'brutality_tension'
  | 'mazing_depth'
  | 'synergy_wackiness'
  | 'multiplayer_replay';

export interface GradeBand {
  grade: string;
  min: number;
  max: number;
  label: string;
  defaultVerdict: string;
}

export interface RoleConfig {
  department?: string;
  tier?: string;
  division?: string;
  title?: string;
  owns?: string[];
}

export interface Hierarchy {
  roles?: Record<string, RoleConfig>;
}

export interface GameplayReport {
  id: string;
  critic: string;
  system_id: string;
  evidence: string;
  round: number;
  axes: Record<string, number>;
  total_score: number;
  grade: string;
  verdict: string;
  summary: string;
  defects: string[];
  fixes: string[];
  tags: string[];
  delta?: number | null;
  penalty?: string | null;
  model?: string;
  notes?: string;
  createdAt: string;
}

export interface GameplayRankingsLedger {
  version: string;
  season: number;
  rubric: {
    axes: string[];
    max_per_axis: number;
    max_total: number;
  };
  reputation_rules: Record<string, number>;
  reports: GameplayReport[];
}

interface CriticStatRow {
  id: string;
  title: string;
  points: number;
  reports: number;
  scoreSum: number;
  severeCatches: number;
  verifiedImprovements: number;
  breakthroughs: number;
  penalties: number;
  avgScore?: number | null;
}

interface RepEvent {
  reportId: string;
  system_id: string;
  critic: string;
  type: string;
  points: number;
}

interface HistoryRow {
  report: GameplayReport;
  delta: number | null;
}

interface HallOfShameItem {
  system_id: string;
  report: GameplayReport;
  delta: number | null;
  worstAxis: { axis: AxisName; score: number };
}

interface CliFlags {
  [key: string]: string | boolean | string[] | undefined;
  _tags?: string[];
}

interface JudgeSpec {
  binary: string;
  model: string;
  critic: string;
  system_id: string;
  evidence: string;
  round: number;
  args: string[];
  fallback: {
    provider: string;
    url: string;
    model: string;
    stream: boolean;
    think: boolean;
  };
  prompt: string;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const hierarchyPath = path.join(rootDir, 'org', 'hierarchy.json');
const schemaPath = path.join(rootDir, 'critics', 'gameplay_report.schema.json');

export const AXES: readonly AxisName[] = Object.freeze([
  'fun_addiction',
  'brutality_tension',
  'mazing_depth',
  'synergy_wackiness',
  'multiplayer_replay',
]);

export const GRADE_BANDS: readonly GradeBand[] = Object.freeze([
  { grade: 'S', min: 93, max: 100, label: 'LEGENDARY', defaultVerdict: 'LEGENDARY' },
  { grade: 'A', min: 85, max: 92, label: 'KILLER', defaultVerdict: 'PASS' },
  { grade: 'B', min: 75, max: 84, label: 'ADDICTIVE', defaultVerdict: 'HOLD' },
  { grade: 'C', min: 60, max: 74, label: 'DECENT', defaultVerdict: 'HOLD' },
  { grade: 'D', min: 40, max: 59, label: 'SOFT', defaultVerdict: 'REWORK' },
  { grade: 'F', min: 0, max: 39, label: 'BORING', defaultVerdict: 'REJECT' },
]);

export const VERDICTS = new Set(['REJECT', 'REWORK', 'HOLD', 'PASS', 'LEGENDARY']);
export const PENALTIES = new Set(['vague', 'duplicate']);

export const REPUTATION_RULES = Object.freeze({
  verified_improvement: 100,
  verified_improvement_min_delta: 8,
  breakthrough_bonus: 150,
  breakthrough_min_score: 85,
  first_catch_severe: 20,
  first_catch_max_score: 50,
  vague_whining_penalty: -25,
  duplicate_spam_penalty: -25,
});

export const AXIS_TO_CRITIC: Readonly<Record<AxisName, string>> = Object.freeze({
  fun_addiction: 'critic-fun',
  brutality_tension: 'critic-brutality',
  mazing_depth: 'critic-mazing',
  synergy_wackiness: 'critic-synergy',
  multiplayer_replay: 'critic-multiplayer',
});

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

const VAGUE_PATTERNS: readonly RegExp[] = [
  /^(it\s+|this\s+|the\s+(game|mode|wave|boss|build|system|mechanic|balance|map|multiplayer)\s+)?(feels?|is|seems?|plays?)\s+(really\s+|very\s+|too\s+|kinda\s+|super\s+|quite\s+)?(boring|bad|weak|soft|easy|unfair|meh|flat|stale|generic|broken|repetitive|unbalanced|unfun|not\s+(fun|good|great))(\s+(overall|here|currently|still|right now|to me|in general|and\s+(boring|bad|weak|soft|easy|stale|unbalanced|needs?\s+(work|polish|balance))))*\.?$/i,
  /^needs?\s+(more\s+|a\s+lot\s+of\s+)?(fun|polish|balance|work|improvement|depth|difficulty|content|fixing)(\s+(overall|here|badly|soon|please|everywhere))*\.?$/i,
  /^make\s+it\s+(more\s+)?(fun|harder|better|cooler|deeper|wackier|balanced|exciting|addictive)(\s+(overall|please))*\.?$/i,
  /^(not\s+fun|bad\s+balance|too\s+easy|too\s+hard|fix\s+balance|needs?\s+better\s+\w+)(\s+(overall|right now|please))*\.?$/i,
];

const CONCRETE_TOKEN_RX =
  /\b(\d+(\.\d+)?|%|ms|hp|dps|icd|xp|cd|t1|t2|t3|t4|r\d+|wave|waves|boss|bosses|creep|creeps|hound|brute|shaman|harrier|hulk|oculum|tower|towers|branch|branches|chimera|chimeras|fusion|fusions|fuse|anomaly|anomalies|alchemy|primer|detonation|reaction|reactions|scalding|overload|wildfire|grounding|stun|stuns|slow|slows|shred|armor|regen|bounty|bounties|gold|shard|shards|seal|seals|life|lives|leak|leaks|dmg|damage|range|rate|cooldown|splash|aoe|pierce|chain|bounce|bounces|knockback|pull|teleport|siphon|interest|economy|cost|upgrade|upgrades|sell|refund|tier|tiers|maze|mazing|path|paths|pathing|flow|bfs|grid|tile|tiles|obstacle|obstacles|wall|walls|choke|corner|flue|cairn|keystone|formation|formations|relay|aura|buff|debuff|relic|relics|draft|mutator|mutators|ascension|heat|brutal|merc|mercenary|mercenaries|versus|pvp|coop|co-op|rival|ai|opponent|multiplayer|desync|lockstep|seed|replay|win|loss|lose|victory|defeat|afk|idle|snowball|comeback|spike|spikes|pacing|curve|scaling|multiplier|kill|kills|spawn|spawns|flying|air|ground|hazard|pool|burn|freeze|shock|mist|overclock|barrage|arrow|frost|cannon|arcane|glacier|tesla|ballista|obelisk|drowned|kiln|ash|flanker|flankers|overkill|graft|volley|harpoon|geyser|mire|mortar|refractor|vitriol|maelstrom|shatter|conductor|polarity|impaler|monolith|boiler|dynamo|howitzer|repeater|lances?|quake|modifier|modifiers|socket|sockets|targeting)\b/i;

function loadHierarchy(): Hierarchy {
  return JSON.parse(fs.readFileSync(hierarchyPath, 'utf8')) as Hierarchy;
}

function getGameplayCriticSpecialists(hierarchy: Hierarchy): Array<{ id: string; title: string }> {
  return Object.entries(hierarchy.roles || {})
    .filter(([, cfg]) => cfg.department === 'art-critic' && cfg.tier === 'specialist' && cfg.division === 'gameplay')
    .map(([id, cfg]) => ({ id, title: cfg.title || id }));
}

export function gradeForScore(score: number): GradeBand {
  const band = GRADE_BANDS.find((b) => score >= b.min && score <= b.max);
  return band || GRADE_BANDS[GRADE_BANDS.length - 1];
}

export function verdictForGrade(grade: string | undefined): string {
  const band = GRADE_BANDS.find((b) => b.grade === grade);
  return band ? band.defaultVerdict : 'REJECT';
}

export function validateDefectSpecificity(text: string): string | null {
  const trimmed = String(text || '').trim();
  if (trimmed.length < 15) {
    return `too short (${trimmed.length} < 15 chars): "${trimmed}"`;
  }
  for (const rx of VAGUE_PATTERNS) {
    if (rx.test(trimmed)) {
      return `vague whining rejected: "${trimmed}"`;
    }
  }
  if (!CONCRETE_TOKEN_RX.test(trimmed)) {
    return `lacks concrete metric/wave/mechanic reference: "${trimmed}"`;
  }
  return null;
}

export function checkFirewallIntegrity(hierarchy: Hierarchy = loadHierarchy()): string[] {
  const errors: string[] = [];
  const roles = hierarchy.roles || {};
  if (!roles['critic-manager']) {
    errors.push("Missing 'critic-manager' role in org/hierarchy.json");
  }
  const specs = getGameplayCriticSpecialists(hierarchy);
  if (specs.length < 5) {
    errors.push(`Expected at least 5 gameplay critic specialists, found ${specs.length}`);
  }
  for (const [roleId, cfg] of Object.entries(roles)) {
    const owns = cfg.owns || [];
    if (cfg.department === 'art-critic') {
      for (const pat of owns) {
        if (
          CRITIC_FORBIDDEN_EXACT.has(pat) ||
          CRITIC_FORBIDDEN_PREFIXES.some((p) => pat.startsWith(p))
        ) {
          errors.push(`CRITIC FIREWALL VIOLATION: '${roleId}' owns forbidden path '${pat}'`);
        }
      }
    }
    if (cfg.department === 'art' || cfg.department === 'coding' || PRODUCTION_ROLES.has(roleId)) {
      for (const pat of owns) {
        if (pat === 'critics' || pat.startsWith('critics/')) {
          errors.push(`PRODUCTION FIREWALL VIOLATION: '${roleId}' owns critic path '${pat}'`);
        }
      }
    }
  }
  return errors;
}

export function validateReport(
  rawReport: unknown,
  {
    validCritics,
    allowVaguePenalty = false,
  }: { validCritics?: Set<string>; allowVaguePenalty?: boolean } = {},
): string[] {
  const errors: string[] = [];
  if (!rawReport || typeof rawReport !== 'object' || Array.isArray(rawReport)) {
    return ['Report must be a JSON object'];
  }

  const report = rawReport as Record<string, unknown>;

  const allowedKeys = new Set([
    'id',
    'critic',
    'system_id',
    'evidence',
    'round',
    'axes',
    'total_score',
    'grade',
    'verdict',
    'summary',
    'defects',
    'fixes',
    'tags',
    'delta',
    'penalty',
    'model',
    'notes',
    'createdAt',
  ]);
  for (const k of Object.keys(report)) {
    if (!allowedKeys.has(k)) {
      errors.push(`Unexpected property '${k}'`);
    }
  }

  const id = typeof report.id === 'string' ? report.id : '';
  if (!/^GAME-\d{3,}$/.test(id)) {
    errors.push(`Invalid report id '${String(report.id)}' (expected GAME-001+)`);
  }
  if (validCritics && (typeof report.critic !== 'string' || !validCritics.has(report.critic))) {
    errors.push(`Invalid gameplay critic '${String(report.critic)}'. Allowed: ${[...validCritics].join(', ')}`);
  }
  if (
    typeof report.system_id !== 'string' ||
    !/^[a-z0-9][a-z0-9_.:/-]*$/.test(report.system_id) ||
    report.system_id.length < 2
  ) {
    errors.push(`Invalid system_id '${String(report.system_id)}'`);
  }
  if (typeof report.evidence !== 'string' || !report.evidence.trim()) {
    errors.push('evidence must be a non-empty string');
  }
  if (typeof report.round !== 'number' || !Number.isInteger(report.round) || report.round < 1) {
    errors.push(`round must be integer >= 1 (got ${String(report.round)})`);
  }

  let axisSum = 0;
  if (!report.axes || typeof report.axes !== 'object' || Array.isArray(report.axes)) {
    errors.push('axes must be an object with all 5 rubric axes');
  } else {
    const axesObj = report.axes as Record<string, unknown>;
    for (const k of Object.keys(axesObj)) {
      if (!AXES.includes(k as AxisName)) errors.push(`Unknown axis '${k}'`);
    }
    for (const axis of AXES) {
      const val = axesObj[axis];
      if (typeof val !== 'number' || !Number.isInteger(val) || val < 0 || val > 20) {
        errors.push(`Axis '${axis}' must be integer in [0, 20] (got ${String(val)})`);
      } else {
        axisSum += val;
      }
    }
  }

  const totalScore = report.total_score;
  if (typeof totalScore !== 'number' || !Number.isInteger(totalScore) || totalScore < 0 || totalScore > 100) {
    errors.push(`total_score must be integer in [0, 100] (got ${String(totalScore)})`);
  } else if (report.axes && axisSum !== totalScore) {
    errors.push(`Score sum mismatch: sum(axes)=${axisSum} != total_score=${totalScore}`);
  }

  const expectedGrade = gradeForScore(typeof totalScore === 'number' && Number.isInteger(totalScore) ? totalScore : axisSum).grade;
  if (report.grade !== expectedGrade) {
    errors.push(`Grade mismatch: score ${String(totalScore)} requires grade '${expectedGrade}' (got '${String(report.grade)}')`);
  }
  if (typeof report.verdict !== 'string' || !VERDICTS.has(report.verdict)) {
    errors.push(`Invalid verdict '${String(report.verdict)}'`);
  }
  if (typeof report.summary !== 'string' || report.summary.trim().length < 15) {
    errors.push('summary must be at least 15 characters');
  }

  const skipVague = allowVaguePenalty && report.penalty === 'vague';

  if (!Array.isArray(report.defects) || report.defects.length < 2) {
    errors.push('defects must contain at least 2 concrete gameplay defects');
  } else {
    const seen = new Set<string>();
    report.defects.forEach((d, i) => {
      if (typeof d !== 'string') {
        errors.push(`defect[${i}] must be a string`);
        return;
      }
      const norm = d.trim().toLowerCase();
      if (seen.has(norm)) errors.push(`defect[${i}] duplicates an earlier defect`);
      seen.add(norm);
      if (!skipVague) {
        const msg = validateDefectSpecificity(d);
        if (msg) errors.push(`defect[${i}] ${msg}`);
      }
    });
  }

  if (!Array.isArray(report.fixes) || report.fixes.length < 2) {
    errors.push('fixes must contain at least 2 surgical actionable fixes');
  } else {
    const seen = new Set<string>();
    report.fixes.forEach((f, i) => {
      if (typeof f !== 'string') {
        errors.push(`fix[${i}] must be a string`);
        return;
      }
      const trimmed = f.trim();
      if (!skipVague && trimmed.length < 15) {
        errors.push(`fix[${i}] too short (${trimmed.length} < 15 chars): "${trimmed}"`);
      }
      const norm = trimmed.toLowerCase();
      if (seen.has(norm)) errors.push(`fix[${i}] duplicates an earlier fix`);
      seen.add(norm);
    });
  }

  if (!Array.isArray(report.tags)) {
    errors.push('tags must be an array of strings');
  }
  if (
    report.penalty !== undefined &&
    report.penalty !== null &&
    (typeof report.penalty !== 'string' || !PENALTIES.has(report.penalty))
  ) {
    errors.push(`Invalid penalty '${String(report.penalty)}' (allowed: vague, duplicate, null)`);
  }
  if (typeof report.createdAt !== 'string' || !report.createdAt.trim()) {
    errors.push('createdAt must be a non-empty ISO timestamp string');
  }

  return errors;
}

function criticBadge(points: number, improvements: number, penalties: number): string {
  if (points >= 400) return 'Apex Designer';
  if (points >= 200) return 'Fun Warden';
  if (improvements > 0) return 'Sharp Scalpel';
  if (points < 0 || penalties > 0) return 'On Probation';
  return 'Playtest Judge';
}

function findWorstAxis(axes: Record<string, number>): { axis: AxisName; score: number } {
  let worst: AxisName = AXES[0];
  let minVal = axes[worst];
  for (const a of AXES) {
    if (axes[a] < minVal) {
      minVal = axes[a];
      worst = a;
    }
  }
  return { axis: worst, score: minVal };
}

function mdCell(text: unknown): string {
  return String(text ?? '')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, ' ')
    .trim();
}

function fmtDelta(delta: number | null | undefined): string {
  if (delta === null || delta === undefined) return '—';
  if (delta > 0) return `+${delta}`;
  return String(delta);
}

export function computeAnalytics(ledger: GameplayRankingsLedger, hierarchy: Hierarchy = loadHierarchy()) {
  const rules = { ...REPUTATION_RULES, ...(ledger.reputation_rules || {}) };
  const specialists = getGameplayCriticSpecialists(hierarchy);
  const stats = new Map<string, CriticStatRow>();

  for (const s of specialists) {
    stats.set(s.id, {
      id: s.id,
      title: s.title,
      points: 0,
      reports: 0,
      scoreSum: 0,
      severeCatches: 0,
      verifiedImprovements: 0,
      breakthroughs: 0,
      penalties: 0,
    });
  }

  const ensureCritic = (id: string): CriticStatRow => {
    let row = stats.get(id);
    if (!row) {
      row = {
        id,
        title: id,
        points: 0,
        reports: 0,
        scoreSum: 0,
        severeCatches: 0,
        verifiedImprovements: 0,
        breakthroughs: 0,
        penalties: 0,
      };
      stats.set(id, row);
    }
    return row;
  };

  const reports = ledger.reports || [];
  const indexed = reports.map((r, idx) => ({ r, idx }));
  const bySystem = new Map<string, Array<{ r: GameplayReport; idx: number }>>();
  const computedDeltas = new Map<string, number | null>();
  const events: RepEvent[] = [];

  for (const item of indexed) {
    const { r } = item;
    const c = ensureCritic(r.critic);
    c.reports += 1;
    c.scoreSum += r.total_score;

    if (r.penalty === 'vague') {
      c.points += rules.vague_whining_penalty;
      c.penalties += 1;
      events.push({
        reportId: r.id,
        system_id: r.system_id,
        critic: r.critic,
        type: 'vague_whining_penalty',
        points: rules.vague_whining_penalty,
      });
    } else if (r.penalty === 'duplicate') {
      c.points += rules.duplicate_spam_penalty;
      c.penalties += 1;
      events.push({
        reportId: r.id,
        system_id: r.system_id,
        critic: r.critic,
        type: 'duplicate_spam_penalty',
        points: rules.duplicate_spam_penalty,
      });
      computedDeltas.set(r.id, null);
      continue;
    }

    let bucket = bySystem.get(r.system_id);
    if (!bucket) {
      bucket = [];
      bySystem.set(r.system_id, bucket);
    }
    bucket.push(item);
  }

  const scoreHistory = new Map<string, HistoryRow[]>();
  const hallOfShame: HallOfShameItem[] = [];

  for (const [systemId, items] of bySystem.entries()) {
    items.sort((a, b) => a.r.round - b.r.round || a.idx - b.idx);
    const historyRows: HistoryRow[] = [];
    for (let i = 0; i < items.length; i += 1) {
      const cur = items[i].r;
      if (i === 0) {
        computedDeltas.set(cur.id, null);
        historyRows.push({ report: cur, delta: null });
        if (cur.total_score < rules.first_catch_max_score) {
          const c = ensureCritic(cur.critic);
          c.points += rules.first_catch_severe;
          c.severeCatches += 1;
          events.push({
            reportId: cur.id,
            system_id: systemId,
            critic: cur.critic,
            type: 'first_catch_severe',
            points: rules.first_catch_severe,
          });
        }
      } else {
        const prev = items[i - 1].r;
        const delta = cur.total_score - prev.total_score;
        computedDeltas.set(cur.id, delta);
        historyRows.push({ report: cur, delta });

        const prevCritic = ensureCritic(prev.critic);
        if (delta >= rules.verified_improvement_min_delta) {
          prevCritic.points += rules.verified_improvement;
          prevCritic.verifiedImprovements += 1;
          events.push({
            reportId: cur.id,
            system_id: systemId,
            critic: prev.critic,
            type: 'verified_improvement',
            points: rules.verified_improvement,
          });
        }
        if (prev.total_score < rules.breakthrough_min_score && cur.total_score >= rules.breakthrough_min_score) {
          prevCritic.points += rules.breakthrough_bonus;
          prevCritic.breakthroughs += 1;
          events.push({
            reportId: cur.id,
            system_id: systemId,
            critic: prev.critic,
            type: 'breakthrough_bonus',
            points: rules.breakthrough_bonus,
          });
        }
      }
    }
    scoreHistory.set(systemId, historyRows);
    const latest = historyRows[historyRows.length - 1];
    hallOfShame.push({
      system_id: systemId,
      report: latest.report,
      delta: latest.delta,
      worstAxis: findWorstAxis(latest.report.axes),
    });
  }

  hallOfShame.sort((a, b) => {
    if (a.report.total_score !== b.report.total_score) {
      return a.report.total_score - b.report.total_score;
    }
    return a.system_id.localeCompare(b.system_id);
  });

  const leaderboard = [...stats.values()]
    .map((row) => ({
      ...row,
      avgScore: row.reports > 0 ? Number((row.scoreSum / row.reports).toFixed(1)) : null,
    }))
    .sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.verifiedImprovements !== a.verifiedImprovements) {
        return b.verifiedImprovements - a.verifiedImprovements;
      }
      if (b.severeCatches !== a.severeCatches) return b.severeCatches - a.severeCatches;
      return a.id.localeCompare(b.id);
    });

  return { hallOfShame, scoreHistory, leaderboard, computedDeltas, events };
}

export function renderRankingsMarkdown(ledger: GameplayRankingsLedger, hierarchy: Hierarchy = loadHierarchy()): string {
  const { hallOfShame, scoreHistory, leaderboard } = computeAnalytics(ledger, hierarchy);
  const lines: string[] = [
    `# Cairnfall — Gameplay Critic Rankings & Hall of Shame (Season ${ledger.season || 1})`,
    '',
    'Generated automatically by `npm run critics:game:rank` from `critics/gameplay_rankings.json`. Owned by `@critic-manager`.',
    '',
    '## 1. Hall of Shame (Worst → Best)',
    '',
  ];

  if (hallOfShame.length === 0) {
    lines.push('_No gameplay critiques filed yet. Submit a ruthless teardown with `node scripts/game-critic-judge.ts submit`._');
  } else {
    lines.push('| Rank | System | Grade | Score | Delta | Worst Axis | Critic | #1 Defect |');
    lines.push('| ---: | :--- | :---: | ---: | ---: | :--- | :--- | :--- |');
    hallOfShame.forEach((item, i) => {
      const r = item.report;
      const band = gradeForScore(r.total_score);
      lines.push(
        `| #${i + 1} | \`${item.system_id}\` | ${r.grade} (${band.label}) | **${r.total_score}** | ${fmtDelta(item.delta)} | \`${item.worstAxis.axis}\` (${item.worstAxis.score}/20) | \`@${r.critic}\` | ${mdCell(r.defects[0])} |`,
      );
    });
  }

  lines.push('', '## 2. Score History', '');
  if (scoreHistory.size === 0) {
    lines.push('_No round progression recorded yet._');
  } else {
    const ids = [...scoreHistory.keys()].sort((a, b) => a.localeCompare(b));
    lines.push('| System | Round | Report ID | Score | Delta | Grade | Verdict | Critic |');
    lines.push('| :--- | ---: | :--- | ---: | ---: | :---: | :--- | :--- |');
    for (const id of ids) {
      for (const row of scoreHistory.get(id) || []) {
        const r = row.report;
        lines.push(
          `| \`${id}\` | R${r.round} | ${r.id} | ${r.total_score} | ${fmtDelta(row.delta)} | ${r.grade} | ${r.verdict} | \`@${r.critic}\` |`,
        );
      }
    }
  }

  lines.push('', '## 3. Gameplay Critic Reputation Leaderboard', '');
  lines.push('| Rank | Critic | Title | Points | Reports | Severe Catches (<50) | Verified +8 | Breakthroughs (>=85) | Penalties | Avg Score |');
  lines.push('| ---: | :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
  leaderboard.forEach((c, i) => {
    const badge = criticBadge(c.points, c.verifiedImprovements, c.penalties);
    const avgLabel = c.avgScore === null ? '—' : c.avgScore.toFixed(1);
    lines.push(
      `| #${i + 1} | \`@${c.id}\` | ${badge} | **${c.points}** | ${c.reports} | ${c.severeCatches} | ${c.verifiedImprovements} | ${c.breakthroughs} | ${c.penalties} | ${avgLabel} |`,
    );
  });
  lines.push('');

  return lines.join('\n');
}

function emptyLedger(): GameplayRankingsLedger {
  return {
    version: '1.0.0',
    season: 1,
    rubric: {
      axes: [...AXES],
      max_per_axis: 20,
      max_total: 100,
    },
    reputation_rules: { ...REPUTATION_RULES },
    reports: [],
  };
}

function loadLedger(rankingsPath: string): GameplayRankingsLedger {
  if (!fs.existsSync(rankingsPath)) return emptyLedger();
  return JSON.parse(fs.readFileSync(rankingsPath, 'utf8')) as GameplayRankingsLedger;
}

function saveLedger(rankingsPath: string, ledger: GameplayRankingsLedger): void {
  fs.mkdirSync(path.dirname(rankingsPath), { recursive: true });
  fs.writeFileSync(rankingsPath, `${JSON.stringify(ledger, null, 2)}\n`);
}

function saveMarkdown(reportMdPath: string, content: string): void {
  fs.mkdirSync(path.dirname(reportMdPath), { recursive: true });
  fs.writeFileSync(reportMdPath, content);
}

function parseCli(argv: string[]): { cmd: string | undefined; flags: CliFlags } {
  const cmd = argv[0];
  const flags: CliFlags = {};
  const multiTags: string[] = [];
  for (let i = 1; i < argv.length; i += 1) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const eqIdx = token.indexOf('=');
      if (eqIdx !== -1) {
        const key = token.slice(2, eqIdx);
        const val = token.slice(eqIdx + 1);
        if (key === 'tag') multiTags.push(val);
        else flags[key] = val;
        continue;
      }
      const key = token.slice(2);
      const val = argv[i + 1];
      if (val === undefined || val.startsWith('--')) {
        flags[key] = true;
      } else {
        if (key === 'tag') multiTags.push(val);
        else flags[key] = val;
        i += 1;
      }
    } else {
      throw new Error(`Unexpected positional argument: ${token}`);
    }
  }
  if (multiTags.length > 0) flags._tags = multiTags;
  return { cmd, flags };
}

function parseTags(flags: CliFlags): string[] {
  const list: string[] = [];
  if (typeof flags.tags === 'string') {
    list.push(...flags.tags.split(',').map((s) => s.trim()).filter(Boolean));
  }
  if (Array.isArray(flags._tags)) {
    list.push(...flags._tags.map((s) => String(s).trim()).filter(Boolean));
  }
  return [...new Set(list)];
}

function nextReportId(ledger: GameplayRankingsLedger): string {
  const maxNum = (ledger.reports || []).reduce((max, r) => {
    const m = /^GAME-(\d+)$/.exec(r.id || '');
    return m ? Math.max(max, Number(m[1])) : max;
  }, 0);
  return `GAME-${String(maxNum + 1).padStart(3, '0')}`;
}

function nextRoundForSystem(ledger: GameplayRankingsLedger, systemId: string): number {
  const maxRound = (ledger.reports || [])
    .filter((r) => r.system_id === systemId && r.penalty !== 'duplicate')
    .reduce((max, r) => Math.max(max, Number(r.round) || 0), 0);
  return maxRound + 1;
}

function parseAxesString(raw: unknown): Record<string, number> {
  const parts = String(raw)
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s !== '');
  if (parts.length !== 5) {
    throw new Error(`--axes must have exactly 5 comma-separated integers (got ${parts.length}): "${String(raw)}"`);
  }
  const obj: Record<string, number> = {};
  AXES.forEach((axis, i) => {
    const num = Number(parts[i]);
    if (!Number.isInteger(num) || num < 0 || num > 20) {
      throw new Error(`--axes value for '${axis}' must be integer 0..20 (got '${parts[i]}')`);
    }
    obj[axis] = num;
  });
  return obj;
}

function splitItems(raw: unknown): string[] {
  if (typeof raw !== 'string') return [];
  return raw
    .split('||')
    .map((s) => s.trim())
    .filter(Boolean);
}

function findAgyBinary(): string {
  const localAgy = path.join(os.homedir(), '.local', 'bin', 'agy');
  if (fs.existsSync(localAgy)) return localAgy;
  return 'agy';
}

export function buildJudgeSpec({
  systemId,
  evidence = 'live-sim',
  critic,
  round = 1,
  timeout = '90s',
  model = 'gemini-4-neon-medium',
}: {
  systemId: string;
  evidence?: string;
  critic: string;
  round?: number;
  timeout?: string;
  model?: string;
}): JudgeSpec {
  const prompt = [
    `[Cairnfall Gameplay Critic: ${critic}] You are an independent, ruthless game-design critic judging Cairnfall for maximum FUN, BRUTALITY, WACKINESS, and REPLAYABILITY (NOT "good enough for indie").`,
    `System ID: ${systemId}`,
    `Evidence: ${evidence}`,
    `Round: ${round}`,
    '',
    'Score strictly on 5 integer axes (0-20 each; total_score MUST equal sum(axes)):',
    '- fun_addiction (0-20): instant hook, crunchy loops, "one more run" pull',
    '- brutality_tension (0-20): lethality, boss dread, economy squeeze, zero AFK cruise',
    '- mazing_depth (0-20): 28x40 WC3 octile pathing puzzles, choke mastery, anti-cheese',
    '- synergy_wackiness (0-20): 3-path crosspaths (4-2-0), Chimera fusions, Anomalies, Alchemy combos',
    '- multiplayer_replay (0-20): versus/co-op rivalry, merc sends, AI rival, Ascension replay',
    '',
    'Grade bands: 0-39 F (BORING), 40-59 D (SOFT), 60-74 C (DECENT), 75-84 B (ADDICTIVE), 85-92 A (KILLER), 93-100 S (LEGENDARY).',
    'Rules: ZERO flattery, ZERO vague whining. Provide >= 2 concrete gameplay defects (>=15 chars each citing metrics/waves/towers/mechanics) and >= 2 surgical actionable fixes (>=15 chars each).',
    'Return ONLY strict JSON matching critics/gameplay_report.schema.json.',
  ].join('\n');

  const binary = findAgyBinary();
  const args = [
    '--mode', 'plan',
    '--sandbox',
    '--model', model,
    '--effort', 'medium',
    '--disable-slash-commands',
    '--output-format', 'json',
    '--json-schema', schemaPath,
    '--print-timeout', timeout,
    `--print=${prompt}`,
  ];

  const fallback = {
    provider: 'ollama',
    url: 'http://127.0.0.1:11434/api/chat',
    model: 'gemma4:latest',
    stream: false,
    think: false,
  };

  return { binary, model, critic, system_id: systemId, evidence, round, args, fallback, prompt };
}

export function buildLoopPlan(
  ledger: GameplayRankingsLedger,
  { maxRounds = 3, targetScore = 85 }: { maxRounds?: number; targetScore?: number } = {},
  hierarchy: Hierarchy = loadHierarchy(),
) {
  const { hallOfShame } = computeAnalytics(ledger, hierarchy);
  const candidates = hallOfShame.filter((item) => item.report.total_score < targetScore);
  const tasks: Array<Record<string, unknown>> = [];

  for (const item of candidates) {
    const r = item.report;
    const worstAxis = item.worstAxis.axis;
    const recommendedCritic = AXIS_TO_CRITIC[worstAxis] || r.critic;
    const rounds: Array<{ round: number; critic: string; command: string }> = [];
    for (let step = 1; step <= maxRounds; step += 1) {
      const nextRound = r.round + step;
      const criticForStep = step === 1 ? recommendedCritic : r.critic;
      rounds.push({
        round: nextRound,
        critic: criticForStep,
        command: `node scripts/game-critic-judge.ts judge --system ${item.system_id} --evidence ${r.evidence} --critic ${criticForStep} --round ${nextRound}`,
      });
    }
    tasks.push({
      priority: tasks.length + 1,
      system_id: item.system_id,
      current_score: r.total_score,
      gap_to_target: targetScore - r.total_score,
      grade: r.grade,
      worst_axis: worstAxis,
      worst_axis_score: item.worstAxis.score,
      top_defect: r.defects[0],
      recommended_critic: recommendedCritic,
      rounds,
    });
  }

  return {
    target_score: targetScore,
    max_rounds: maxRounds,
    systems_below_target: tasks.length,
    total_systems: hallOfShame.length,
    plan: tasks,
  };
}

function submitReportToLedger(
  ledger: GameplayRankingsLedger,
  candidate: GameplayReport,
  {
    validCritics,
    allowVaguePenalty,
    rankingsPath,
    reportMdPath,
    hierarchy,
  }: {
    validCritics: Set<string>;
    allowVaguePenalty: boolean;
    rankingsPath: string;
    reportMdPath: string;
    hierarchy: Hierarchy;
  },
):
  | { ok: false; errors: string[] }
  | { ok: true; report: GameplayReport; delta: number | null; events: RepEvent[] } {
  const errors = validateReport(candidate, { validCritics, allowVaguePenalty });
  if (errors.length > 0) return { ok: false, errors };

  if ((ledger.reports || []).some((r) => r.id === candidate.id)) {
    return { ok: false, errors: [`Duplicate report id '${candidate.id}'`] };
  }

  if (
    candidate.penalty !== 'duplicate' &&
    (ledger.reports || []).some(
      (r) =>
        r.penalty !== 'duplicate' &&
        r.critic === candidate.critic &&
        r.system_id === candidate.system_id &&
        r.round === candidate.round,
    )
  ) {
    return {
      ok: false,
      errors: [
        `Duplicate round submission for (${candidate.critic}, ${candidate.system_id}, R${candidate.round}). Pass --penalty duplicate to record spam penalty.`,
      ],
    };
  }

  ledger.reports.push(candidate);
  const analytics = computeAnalytics(ledger, hierarchy);
  const delta = analytics.computedDeltas.get(candidate.id) ?? null;
  candidate.delta = delta;

  saveLedger(rankingsPath, ledger);
  const md = renderRankingsMarkdown(ledger, hierarchy);
  saveMarkdown(reportMdPath, md);

  const triggered = analytics.events.filter((e) => e.reportId === candidate.id);
  return { ok: true, report: candidate, delta, events: triggered };
}

async function callOllamaFallback(spec: JudgeSpec): Promise<string> {
  const res = await fetch(spec.fallback.url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: spec.fallback.model,
      stream: false,
      think: false,
      format: 'json',
      messages: [
        { role: 'system', content: 'Return ONLY a single valid JSON object matching the requested gameplay critique schema.' },
        { role: 'user', content: spec.prompt },
      ],
    }),
  });
  if (!res.ok) throw new Error(`Ollama HTTP ${res.status}: ${await res.text()}`);
  const data = (await res.json()) as { message?: { content?: string } };
  return data?.message?.content || '';
}

function verifyLedgerAndSync(ledger: GameplayRankingsLedger, reportMdPath: string, hierarchy: Hierarchy): string[] {
  const errors: string[] = [];
  errors.push(...checkFirewallIntegrity(hierarchy));

  if (!ledger || typeof ledger !== 'object') {
    errors.push('Ledger must be a JSON object');
    return errors;
  }
  if (!Array.isArray(ledger.reports)) {
    errors.push('Ledger missing reports array');
    return errors;
  }
  if (!ledger.rubric || !Array.isArray(ledger.rubric.axes) || ledger.rubric.axes.join(',') !== AXES.join(',')) {
    errors.push(`Ledger rubric.axes must be [${AXES.join(', ')}]`);
  }

  const validCritics = new Set(getGameplayCriticSpecialists(hierarchy).map((c) => c.id));
  const seenIds = new Set<string>();

  for (const r of ledger.reports) {
    if (seenIds.has(r.id)) errors.push(`Duplicate report id: ${r.id}`);
    seenIds.add(r.id);

    for (const msg of validateReport(r, { validCritics, allowVaguePenalty: true })) {
      errors.push(`${r.id || '(no-id)'}: ${msg}`);
    }
  }

  if (errors.length === 0) {
    const analytics = computeAnalytics(ledger, hierarchy);
    for (const r of ledger.reports) {
      if (r.delta !== undefined) {
        const expected = analytics.computedDeltas.get(r.id) ?? null;
        if (r.delta !== expected) {
          errors.push(`${r.id}: stored delta (${r.delta}) != computed delta (${expected})`);
        }
      }
    }

    const expectedMd = renderRankingsMarkdown(ledger, hierarchy);
    if (!fs.existsSync(reportMdPath)) {
      errors.push(`Missing rankings markdown: ${path.relative(rootDir, reportMdPath)} (run: npm run critics:game:rank)`);
    } else if (fs.readFileSync(reportMdPath, 'utf8') !== expectedMd) {
      errors.push(`Rankings markdown out of sync: ${path.relative(rootDir, reportMdPath)} (run: npm run critics:game:rank)`);
    }
  }

  return errors;
}

async function main(): Promise<void> {
  let parsed: { cmd: string | undefined; flags: CliFlags };
  try {
    parsed = parseCli(process.argv.slice(2));
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }

  const { cmd, flags } = parsed;
  const rankingsPath = typeof flags.rankings === 'string'
    ? path.resolve(rootDir, flags.rankings)
    : path.join(rootDir, 'critics', 'gameplay_rankings.json');
  const reportMdPath = typeof flags['report-md'] === 'string'
    ? path.resolve(rootDir, flags['report-md'])
    : path.join(rootDir, 'critics', 'GAMEPLAY_RANKINGS.md');

  const hierarchy = loadHierarchy();
  const validCritics = new Set(getGameplayCriticSpecialists(hierarchy).map((c) => c.id));

  if (cmd === 'submit') {
    const ledger = loadLedger(rankingsPath);
    let candidate: GameplayReport;
    try {
      if (typeof flags.file === 'string') {
        const raw = JSON.parse(fs.readFileSync(path.resolve(rootDir, flags.file), 'utf8')) as Record<string, unknown>;
        const rawAxes = raw.axes && typeof raw.axes === 'object' ? (raw.axes as Record<string, unknown>) : undefined;
        const total =
          typeof raw.total_score === 'number' && Number.isInteger(raw.total_score)
            ? raw.total_score
            : rawAxes
              ? AXES.reduce((acc, a) => acc + (typeof rawAxes[a] === 'number' && Number.isInteger(rawAxes[a]) ? rawAxes[a] : 0), 0)
              : NaN;
        const grade = typeof raw.grade === 'string'
          ? raw.grade
          : Number.isInteger(total)
            ? gradeForScore(total).grade
            : '';
        const sysId = String(raw.system_id || raw.asset_id || '');
        candidate = {
          id: typeof raw.id === 'string' ? raw.id : nextReportId(ledger),
          critic: String(raw.critic ?? ''),
          system_id: sysId,
          evidence: String(raw.evidence || raw.image_path || 'live-sim'),
          round: typeof raw.round === 'number' ? raw.round : nextRoundForSystem(ledger, sysId),
          axes: (rawAxes || {}) as Record<string, number>,
          total_score: typeof raw.total_score === 'number' ? raw.total_score : total,
          grade,
          verdict: typeof raw.verdict === 'string' ? raw.verdict : verdictForGrade(grade),
          summary: String(raw.summary ?? ''),
          defects: Array.isArray(raw.defects) ? (raw.defects as string[]) : [],
          fixes: Array.isArray(raw.fixes) ? (raw.fixes as string[]) : [],
          tags: Array.isArray(raw.tags) ? (raw.tags as string[]) : parseTags(flags),
          penalty:
            typeof flags.penalty === 'string'
              ? flags.penalty
              : typeof raw.penalty === 'string'
                ? raw.penalty
                : null,
          createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
        };
        if (typeof raw.model === 'string') candidate.model = raw.model;
        if (raw.notes || flags.notes) candidate.notes = String(flags.notes || raw.notes);
      } else {
        const sysId = String(flags.system || flags.asset || '');
        const evidence = String(flags.evidence || flags.image || 'live-sim');
        const critic = typeof flags.critic === 'string' ? flags.critic : '';
        const summary = typeof flags.summary === 'string' ? flags.summary : '';
        const defects = typeof flags.defects === 'string' ? flags.defects : '';
        const fixes = typeof flags.fixes === 'string' ? flags.fixes : '';
        if (!critic || !sysId || !flags.axes || !summary || !defects || !fixes) {
          console.error(
            'Usage: game-critic-judge submit (--file <json> | --critic <critic-*> --system <id> [--evidence <ref>] --axes "f,b,m,s,r" --summary "..." --defects "d1||d2" --fixes "f1||f2" [--round N] [--verdict V] [--tag T] [--penalty vague|duplicate])',
          );
          process.exit(1);
        }
        const axes = parseAxesString(flags.axes);
        const total = AXES.reduce((acc, a) => acc + axes[a], 0);
        const grade = gradeForScore(total).grade;
        const round = flags.round !== undefined ? Number(flags.round) : nextRoundForSystem(ledger, sysId);
        candidate = {
          id: nextReportId(ledger),
          critic,
          system_id: sysId,
          evidence,
          round,
          axes,
          total_score: total,
          grade,
          verdict: typeof flags.verdict === 'string' ? flags.verdict : verdictForGrade(grade),
          summary: summary.trim(),
          defects: splitItems(defects),
          fixes: splitItems(fixes),
          tags: parseTags(flags),
          penalty: typeof flags.penalty === 'string' ? flags.penalty : null,
          createdAt: new Date().toISOString(),
        };
        if (typeof flags.notes === 'string') candidate.notes = flags.notes;
        if (typeof flags.model === 'string') candidate.model = flags.model;
      }
    } catch (err) {
      console.error(`Submit failed: ${err instanceof Error ? err.message : String(err)}`);
      process.exit(1);
    }

    const res = submitReportToLedger(ledger, candidate, {
      validCritics,
      allowVaguePenalty: candidate.penalty === 'vague',
      rankingsPath,
      reportMdPath,
      hierarchy,
    });
    if (!res.ok) {
      console.error(`Gameplay critique REJECTED (${res.errors.length} issue(s)):`);
      for (const e of res.errors) console.error(`  - ${e}`);
      process.exit(1);
    }
    const deltaStr = res.delta === null ? 'new' : `Δ${fmtDelta(res.delta)}`;
    console.log(
      `Submitted ${res.report.id} by @${res.report.critic} -> ${res.report.system_id} R${res.report.round}: ${res.report.total_score}/100 (${res.report.grade}, ${deltaStr})`,
    );
    for (const ev of res.events) {
      console.log(`  [REP] @${ev.critic} ${ev.points >= 0 ? `+${ev.points}` : ev.points} pts (${ev.type})`);
    }
    return;
  }

  if (cmd === 'rank') {
    const ledger = loadLedger(rankingsPath);
    const md = renderRankingsMarkdown(ledger, hierarchy);
    saveMarkdown(reportMdPath, md);
    const { hallOfShame, leaderboard } = computeAnalytics(ledger, hierarchy);
    console.log(`Gameplay Critic rankings updated -> ${path.relative(rootDir, reportMdPath)}`);
    console.log(`  Hall of Shame: ${hallOfShame.length} system(s) tracked`);
    leaderboard.forEach((c, i) => {
      console.log(
        `  #${i + 1} @${c.id.padEnd(20)} ${String(c.points).padStart(4)} pts  (reports:${c.reports} imp:${c.verifiedImprovements} brk:${c.breakthroughs} pen:${c.penalties})`,
      );
    });
    return;
  }

  if (cmd === 'verify') {
    const ledger = loadLedger(rankingsPath);
    const errors = verifyLedgerAndSync(ledger, reportMdPath, hierarchy);
    if (errors.length > 0) {
      console.error(`Gameplay Critic verification FAILED (${errors.length} issue(s)):`);
      for (const e of errors) console.error(`  - ${e}`);
      process.exit(1);
    }
    console.log(
      `Gameplay Critic verification PASSED: ${ledger.reports.length} report(s), firewall intact, GAMEPLAY_RANKINGS.md in sync.`,
    );
    return;
  }

  if (cmd === 'judge') {
    const sysId = typeof flags.system === 'string' ? flags.system : typeof flags.asset === 'string' ? flags.asset : '';
    const evidence = typeof flags.evidence === 'string'
      ? flags.evidence
      : typeof flags.image === 'string'
        ? flags.image
        : 'live-sim';
    const critic = typeof flags.critic === 'string' ? flags.critic : '';
    if (!sysId || !critic) {
      console.error(
        'Usage: node scripts/game-critic-judge.ts judge --system <id> --critic <role> [--evidence <ref>] [--round N] [--timeout 90s] [--dry-run] [--submit]',
      );
      process.exit(1);
    }
    if (!validCritics.has(critic)) {
      console.error(`Invalid gameplay critic '${critic}'. Allowed: ${[...validCritics].join(', ')}`);
      process.exit(1);
    }
    const ledger = loadLedger(rankingsPath);
    const round = flags.round !== undefined ? Number(flags.round) : nextRoundForSystem(ledger, sysId);
    const timeout = typeof flags.timeout === 'string' ? flags.timeout : '90s';
    const spec = buildJudgeSpec({ systemId: sysId, evidence, critic, round, timeout });

    if (flags['dry-run']) {
      console.log(JSON.stringify(spec, null, 2));
      return;
    }

    let rawOutput = '';
    const res = spawnSync(spec.binary, spec.args, { cwd: rootDir, encoding: 'utf8' });
    if (!res.error && res.status === 0 && res.stdout.trim()) {
      rawOutput = res.stdout.trim();
    } else {
      const reason = res.error ? res.error.message : `exit ${res.status}: ${(res.stderr || '').trim().slice(0, 200)}`;
      console.error(`agy judge failed (${reason}); trying local Ollama fallback (${spec.fallback.model})...`);
      try {
        rawOutput = await callOllamaFallback(spec);
      } catch (err) {
        console.error(`Ollama fallback failed: ${err instanceof Error ? err.message : String(err)}`);
        process.exit(1);
      }
    }

    if (flags.submit) {
      let obj: Record<string, unknown>;
      try {
        obj = JSON.parse(rawOutput) as Record<string, unknown>;
      } catch (err) {
        console.error(`Failed to parse judge JSON output: ${err instanceof Error ? err.message : String(err)}`);
        process.exit(1);
      }
      const rawAxes = obj.axes && typeof obj.axes === 'object' ? (obj.axes as Record<string, unknown>) : {};
      const total =
        typeof obj.total_score === 'number' && Number.isInteger(obj.total_score)
          ? obj.total_score
          : AXES.reduce((acc, a) => acc + (typeof rawAxes[a] === 'number' && Number.isInteger(rawAxes[a]) ? rawAxes[a] : 0), 0);
      const grade = typeof obj.grade === 'string' ? obj.grade : gradeForScore(total).grade;
      const candidate: GameplayReport = {
        id: nextReportId(ledger),
        critic,
        system_id: sysId,
        evidence,
        round,
        axes: rawAxes as Record<string, number>,
        total_score: total,
        grade,
        verdict: typeof obj.verdict === 'string' ? obj.verdict : verdictForGrade(grade),
        summary: String(obj.summary ?? ''),
        defects: Array.isArray(obj.defects) ? (obj.defects as string[]) : [],
        fixes: Array.isArray(obj.fixes) ? (obj.fixes as string[]) : [],
        tags: Array.isArray(obj.tags) ? (obj.tags as string[]) : [],
        penalty: null,
        model: typeof obj.model === 'string' ? obj.model : spec.model,
        createdAt: new Date().toISOString(),
      };
      const sub = submitReportToLedger(ledger, candidate, {
        validCritics,
        allowVaguePenalty: false,
        rankingsPath,
        reportMdPath,
        hierarchy,
      });
      if (!sub.ok) {
        console.error(`Judge output rejected by validator:\n${sub.errors.map((e) => `  - ${e}`).join('\n')}`);
        process.exit(1);
      }
      console.log(`Judged & submitted ${sub.report.id}: ${sub.report.total_score}/100 (${sub.report.grade})`);
      return;
    }

    console.log(rawOutput);
    return;
  }

  if (cmd === 'loop') {
    const maxRounds = flags['max-rounds'] !== undefined ? Number(flags['max-rounds']) : 3;
    const targetScore = flags['target-score'] !== undefined ? Number(flags['target-score']) : 85;
    if (!Number.isInteger(maxRounds) || maxRounds < 1) {
      console.error('--max-rounds must be integer >= 1');
      process.exit(1);
    }
    if (!Number.isInteger(targetScore) || targetScore < 1 || targetScore > 100) {
      console.error('--target-score must be integer in [1, 100]');
      process.exit(1);
    }
    const ledger = loadLedger(rankingsPath);
    const plan = buildLoopPlan(ledger, { maxRounds, targetScore }, hierarchy);
    console.log(JSON.stringify(plan, null, 2));
    return;
  }

  console.error('Usage: node scripts/game-critic-judge.ts <submit|rank|verify|judge|loop> [flags]');
  process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
