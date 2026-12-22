#!/usr/bin/env node
/**
 * Independent Art Critic Judge, Rankings, and Loop CLI for Cairnfall Studio.
 * Enforces GTA-6-bar 100-point rubric, anti-whining specificity, two-way
 * Art <-> Art-Critic firewall integrity, and Critic Reputation Economy.
 * Owned by @coding-manager; critic artifacts owned by @critic-manager.
 *
 * Subcommands:
 *   submit  (--file <json> | inline flags) [--penalty <vague|duplicate>]
 *   rank
 *   verify
 *   judge   --asset <id> --image <path> --critic <role> [--round N] [--timeout 90s] [--dry-run] [--submit]
 *   loop    [--max-rounds <N>] [--target-score <S>] [--dry-run]
 *
 * Global flags (for isolated testing):
 *   --rankings <path>   (default: critics/rankings.json)
 *   --report-md <path>  (default: critics/RANKINGS.md)
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export type AxisName =
  | 'silhouette_craft'
  | 'material_lighting'
  | 'world_cohesion'
  | 'clarity_readability'
  | 'aaa_wow_factor';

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

export interface CritiqueReport {
  id: string;
  critic: string;
  asset_id: string;
  image_path: string;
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

export interface RankingsLedger {
  version: string;
  season: number;
  rubric: {
    axes: string[];
    max_per_axis: number;
    max_total: number;
  };
  reputation_rules: Record<string, number>;
  reports: CritiqueReport[];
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
  asset_id: string;
  critic: string;
  type: string;
  points: number;
}

interface HistoryRow {
  report: CritiqueReport;
  delta: number | null;
}

interface HallOfShameItem {
  asset_id: string;
  report: CritiqueReport;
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
  asset_id: string;
  image_path: string;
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
const schemaPath = path.join(rootDir, 'critics', 'critique_report.schema.json');

export const AXES: readonly AxisName[] = Object.freeze([
  'silhouette_craft',
  'material_lighting',
  'world_cohesion',
  'clarity_readability',
  'aaa_wow_factor',
]);

export const GRADE_BANDS: readonly GradeBand[] = Object.freeze([
  { grade: 'S', min: 93, max: 100, label: 'GTA-6 BAR', defaultVerdict: 'GTA6_BENCHMARK' },
  { grade: 'A', min: 85, max: 92, label: 'STUDIO BENCHMARK', defaultVerdict: 'PASS' },
  { grade: 'B', min: 75, max: 84, label: 'STRONG INDIE', defaultVerdict: 'HOLD' },
  { grade: 'C', min: 60, max: 74, label: 'INDIE PASSABLE', defaultVerdict: 'HOLD' },
  { grade: 'D', min: 40, max: 59, label: 'PROTOTYPE', defaultVerdict: 'REWORK' },
  { grade: 'F', min: 0, max: 39, label: 'TRASH', defaultVerdict: 'REJECT' },
]);

export const VERDICTS = new Set(['REJECT', 'REWORK', 'HOLD', 'PASS', 'GTA6_BENCHMARK']);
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
  silhouette_craft: 'critic-silhouette',
  material_lighting: 'critic-lighting',
  world_cohesion: 'critic-environment',
  clarity_readability: 'critic-ui-ux',
  aaa_wow_factor: 'critic-vfx-juice',
});

const CRITIC_FORBIDDEN_PREFIXES = ['src/', 'crates/', 'assets/', 'styles/', 'docs/art/'];
const CRITIC_FORBIDDEN_EXACT = new Set(['index.html', 'docs/art']);
const ART_CREATOR_ROLES = new Set(['art-manager', 'art-background', 'art-models', 'art-vfx']);

const VAGUE_PATTERNS: readonly RegExp[] = [
  /^(it\s+|this\s+|the\s+(scene|asset|art|model|image|render|lighting|ui|vfx)\s+)?(looks?|feels?|is|seems?)\s+(really\s+|very\s+|too\s+|kinda\s+|super\s+|quite\s+)?(bad|ugly|boring|meh|weak|flat|off|cheap|weird|trash|plain|gross|awful|terrible|generic|unpolished|unfinished|amateur|low[\s-]quality|not\s+(great|good))(\s+(overall|here|currently|still|right now|to me|in general|at all|everywhere|and\s+(bad|ugly|boring|meh|weak|flat|off|cheap|weird|generic|plain|needs?\s+(work|polish))))*\.?$/i,
  /^needs?\s+(more\s+|a\s+lot\s+of\s+)?(polish|work|improvement|fixing|detail|love|effort)(\s+(overall|here|badly|soon|please|everywhere))*\.?$/i,
  /^make\s+it\s+(look\s+)?(better|cooler|prettier|nicer|sharper|stronger|more\s+polished|more\s+aaa)(\s+(overall|please))*\.?$/i,
  /^(not\s+good\s+enough|bad\s+lighting|bad\s+art|fix\s+this|needs?\s+better\s+\w+|looks?\s+bad\s+and\s+\w+)(\s+(overall|right now|please))*\.?$/i,
];

const CONCRETE_TOKEN_RX =
  /\b(\d+(\.\d+)?|#[0-9a-f]{3,6}|px|cm|mm|m|deg|rgb|rgba|uv|ao|pbr|lod|fps|hdr|rim|edge|edges|cliff|cliffs|shadow|shadows|specular|roughness|metal|metallic|brass|iron|steel|copper|stone|limestone|basalt|ash|brine|ember|magma|silhouette|bevel|bevels|roof|tower|towers|turret|barrel|base|plinth|skirt|creep|creeps|banner|path|paths|ribbon|tile|tiles|seam|seams|bloom|glow|contrast|hud|ui|button|buttons|margin|padding|camera|pitch|horizon|sky|dome|fog|haze|mist|vapor|corner|corners|top|bottom|left|right|center|centre|upper|lower|north|south|east|west|flue|cairn|gate|spire|spires|column|arch|plate|strap|straps|rivet|rivets|bolt|bolts|horn|horns|staff|visor|wing|wings|hull|coil|coils|crack|cracks|fissure|texture|normal|albedo|occlusion|outline|alpha|gradient|saturation|hue|value|brightness|exposure|frame|panel|dock|bar|slot|viewport|mesh|poly|polygon|triangle|vertex|shader|material|light|lights|lighting|highlight|highlights|midpoint|angle|offset|scale|proportion|proportions|ratio|width|height|depth|gap|overlap|clip|clips|clipping|z-fight|banding|aliasing|blur|arc|bolt|beam|trail|muzzle|impact|crater|decal|projectile|spark|sparks|smoke|ring|icon|icons|label|labels|text|font|grid|wall|walls|door|rampart|ledge|ridge|pillar|crest|flank|floor|ground|border|notch|profile|contour|neck|head|arm|leg|torso|shoulder|maul|censer|hood|pipe|vent|cavity|valve|collar|core|halo|vignette|moon|sun|key|fill|bounce|parapet|overhang|backdrop|gradient|opacity|specular|radius|thickness|density|contrast)\b/i;

function loadHierarchy(): Hierarchy {
  return JSON.parse(fs.readFileSync(hierarchyPath, 'utf8')) as Hierarchy;
}

function getCriticSpecialists(hierarchy: Hierarchy): Array<{ id: string; title: string }> {
  return Object.entries(hierarchy.roles || {})
    .filter(([, cfg]) => cfg.department === 'art-critic' && cfg.tier === 'specialist' && cfg.division !== 'gameplay')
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
    return `lacks concrete visual/spatial/material reference: "${trimmed}"`;
  }
  return null;
}

export function checkFirewallIntegrity(hierarchy: Hierarchy = loadHierarchy()): string[] {
  const errors: string[] = [];
  const roles = hierarchy.roles || {};
  if (!roles['critic-manager']) {
    errors.push("Missing 'critic-manager' role in org/hierarchy.json");
  }
  const specs = getCriticSpecialists(hierarchy);
  if (specs.length < 5) {
    errors.push(`Expected at least 5 art-critic specialists, found ${specs.length}`);
  }
  for (const [roleId, cfg] of Object.entries(roles)) {
    const owns = cfg.owns || [];
    if (cfg.department === 'art-critic') {
      for (const pat of owns) {
        if (
          CRITIC_FORBIDDEN_EXACT.has(pat) ||
          CRITIC_FORBIDDEN_PREFIXES.some((p) => pat.startsWith(p))
        ) {
          errors.push(`ART-CRITIC FIREWALL VIOLATION: '${roleId}' owns forbidden path '${pat}'`);
        }
      }
    }
    if (cfg.department === 'art' || ART_CREATOR_ROLES.has(roleId)) {
      for (const pat of owns) {
        if (pat === 'critics' || pat.startsWith('critics/')) {
          errors.push(`ART CREATOR FIREWALL VIOLATION: '${roleId}' owns critic path '${pat}'`);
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
    'asset_id',
    'image_path',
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
  if (!/^CRIT-\d{3,}$/.test(id)) {
    errors.push(`Invalid report id '${String(report.id)}' (expected CRIT-001+)`);
  }
  if (validCritics && (typeof report.critic !== 'string' || !validCritics.has(report.critic))) {
    errors.push(`Invalid critic '${String(report.critic)}'. Allowed: ${[...validCritics].join(', ')}`);
  }
  if (
    typeof report.asset_id !== 'string' ||
    !/^[a-z0-9][a-z0-9_.:/-]*$/.test(report.asset_id) ||
    report.asset_id.length < 2
  ) {
    errors.push(`Invalid asset_id '${String(report.asset_id)}'`);
  }
  if (typeof report.image_path !== 'string' || !report.image_path.trim()) {
    errors.push('image_path must be a non-empty string');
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
      if (!AXES.includes(k as AxisName)) {
        errors.push(`Unknown axis '${k}'`);
      }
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
    errors.push('defects must contain at least 2 concrete visual defects');
  } else {
    const seen = new Set<string>();
    report.defects.forEach((d, i) => {
      if (typeof d !== 'string') {
        errors.push(`defect[${i}] must be a string`);
        return;
      }
      const norm = d.trim().toLowerCase();
      if (seen.has(norm)) {
        errors.push(`defect[${i}] duplicates an earlier defect`);
      }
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
      if (seen.has(norm)) {
        errors.push(`fix[${i}] duplicates an earlier fix`);
      }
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
  if (points >= 400) return 'Grand Inquisitor';
  if (points >= 200) return 'Eye of Caldera';
  if (improvements > 0) return 'Sharp Scalpel';
  if (points < 0 || penalties > 0) return 'On Probation';
  return 'Bench Judge';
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

export function computeAnalytics(ledger: RankingsLedger, hierarchy: Hierarchy = loadHierarchy()) {
  const rules = { ...REPUTATION_RULES, ...(ledger.reputation_rules || {}) };
  const specialists = getCriticSpecialists(hierarchy);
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

  const byAsset = new Map<string, Array<{ r: CritiqueReport; idx: number }>>();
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
        asset_id: r.asset_id,
        critic: r.critic,
        type: 'vague_whining_penalty',
        points: rules.vague_whining_penalty,
      });
    } else if (r.penalty === 'duplicate') {
      c.points += rules.duplicate_spam_penalty;
      c.penalties += 1;
      events.push({
        reportId: r.id,
        asset_id: r.asset_id,
        critic: r.critic,
        type: 'duplicate_spam_penalty',
        points: rules.duplicate_spam_penalty,
      });
      computedDeltas.set(r.id, null);
      continue;
    }

    let bucket = byAsset.get(r.asset_id);
    if (!bucket) {
      bucket = [];
      byAsset.set(r.asset_id, bucket);
    }
    bucket.push(item);
  }

  const scoreHistory = new Map<string, HistoryRow[]>();
  const hallOfShame: HallOfShameItem[] = [];

  for (const [assetId, items] of byAsset.entries()) {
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
            asset_id: assetId,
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
            asset_id: assetId,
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
            asset_id: assetId,
            critic: prev.critic,
            type: 'breakthrough_bonus',
            points: rules.breakthrough_bonus,
          });
        }
      }
    }
    scoreHistory.set(assetId, historyRows);
    const latest = historyRows[historyRows.length - 1];
    hallOfShame.push({
      asset_id: assetId,
      report: latest.report,
      delta: latest.delta,
      worstAxis: findWorstAxis(latest.report.axes),
    });
  }

  hallOfShame.sort((a, b) => {
    if (a.report.total_score !== b.report.total_score) {
      return a.report.total_score - b.report.total_score;
    }
    return a.asset_id.localeCompare(b.asset_id);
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

function fmtDelta(delta: number | null | undefined): string {
  if (delta === null || delta === undefined) return '—';
  if (delta > 0) return `+${delta}`;
  return String(delta);
}

export function renderRankingsMarkdown(ledger: RankingsLedger, hierarchy: Hierarchy = loadHierarchy()): string {
  const { hallOfShame, scoreHistory, leaderboard } = computeAnalytics(ledger, hierarchy);
  const lines: string[] = [
    `# Cairnfall — Art Critic Rankings & Hall of Shame (Season ${ledger.season || 1})`,
    '',
    'Generated automatically by `npm run critics:rank` from `critics/rankings.json`. Owned by `@critic-manager`.',
    '',
    '## 1. Hall of Shame (Worst → Best)',
    '',
  ];

  if (hallOfShame.length === 0) {
    lines.push('_No critiques filed yet. Submit a ruthless GTA-6-bar visual review with `node scripts/art-critic-judge.ts submit`._');
  } else {
    lines.push('| Rank | Asset | Grade | Score | Delta | Worst Axis | Critic | #1 Defect |');
    lines.push('| ---: | :--- | :---: | ---: | ---: | :--- | :--- | :--- |');
    hallOfShame.forEach((item, i) => {
      const r = item.report;
      const band = gradeForScore(r.total_score);
      lines.push(
        `| #${i + 1} | \`${item.asset_id}\` | ${r.grade} (${band.label}) | **${r.total_score}** | ${fmtDelta(item.delta)} | \`${item.worstAxis.axis}\` (${item.worstAxis.score}/20) | \`@${r.critic}\` | ${mdCell(r.defects[0])} |`,
      );
    });
  }

  lines.push('', '## 2. Score History', '');
  if (scoreHistory.size === 0) {
    lines.push('_No round progression recorded yet._');
  } else {
    const assetIds = [...scoreHistory.keys()].sort((a, b) => a.localeCompare(b));
    lines.push('| Asset | Round | Report ID | Score | Delta | Grade | Verdict | Critic |');
    lines.push('| :--- | ---: | :--- | ---: | ---: | :---: | :--- | :--- |');
    for (const assetId of assetIds) {
      for (const row of scoreHistory.get(assetId) || []) {
        const r = row.report;
        lines.push(
          `| \`${assetId}\` | R${r.round} | ${r.id} | ${r.total_score} | ${fmtDelta(row.delta)} | ${r.grade} | ${r.verdict} | \`@${r.critic}\` |`,
        );
      }
    }
  }

  lines.push('', '## 3. Critic Reputation Leaderboard', '');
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

function emptyLedger(): RankingsLedger {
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

function loadLedger(rankingsPath: string): RankingsLedger {
  if (!fs.existsSync(rankingsPath)) return emptyLedger();
  return JSON.parse(fs.readFileSync(rankingsPath, 'utf8')) as RankingsLedger;
}

function saveLedger(rankingsPath: string, ledger: RankingsLedger): void {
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

function nextReportId(ledger: RankingsLedger): string {
  const maxNum = (ledger.reports || []).reduce((max, r) => {
    const m = /^CRIT-(\d+)$/.exec(r.id || '');
    return m ? Math.max(max, Number(m[1])) : max;
  }, 0);
  return `CRIT-${String(maxNum + 1).padStart(3, '0')}`;
}

function nextRoundForAsset(ledger: RankingsLedger, assetId: string): number {
  const maxRound = (ledger.reports || [])
    .filter((r) => r.asset_id === assetId && r.penalty !== 'duplicate')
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
  assetId,
  imagePath,
  critic,
  round = 1,
  timeout = '90s',
  model = 'gemini-4-neon-medium',
}: {
  assetId: string;
  imagePath: string;
  critic: string;
  round?: number;
  timeout?: string;
  model?: string;
}): JudgeSpec {
  const prompt = [
    `[Cairnfall Art Critic: ${critic}] You are an independent, ruthless AAA art critic judging against the GTA-6 BAR (NOT "good for indie").`,
    `Asset ID: ${assetId}`,
    `Image Path: ${imagePath}`,
    `Round: ${round}`,
    '',
    'Score strictly on 5 integer axes (0-20 each; total_score MUST equal sum(axes)):',
    '- silhouette_craft (0-20): shape language, proportions, mobile zoom readability',
    '- material_lighting (0-20): PBR roughness/metalness, rim separation, shadow grounding, AO',
    '- world_cohesion (0-20): dark-fantasy Planet Caldera basalt/limestone/brine integration',
    '- clarity_readability (0-20): instant <200ms path/tower/threat/HUD legibility',
    '- aaa_wow_factor (0-20): screenshot-worthy atmosphere, punch, polish',
    '',
    'Grade bands: 0-39 F (TRASH), 40-59 D (PROTOTYPE), 60-74 C (INDIE PASSABLE), 75-84 B (STRONG INDIE), 85-92 A (STUDIO BENCHMARK), 93-100 S (GTA-6 BAR).',
    'Rules: ZERO flattery, ZERO vague whining. Provide >= 2 concrete visual defects (>=15 chars each citing specific elements/coords/materials/regions) and >= 2 surgical actionable fixes (>=15 chars each).',
    'Return ONLY strict JSON matching critics/critique_report.schema.json.',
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

  return { binary, model, critic, asset_id: assetId, image_path: imagePath, round, args, fallback, prompt };
}

export function buildLoopPlan(
  ledger: RankingsLedger,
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
        command: `node scripts/art-critic-judge.ts judge --asset ${item.asset_id} --image ${r.image_path} --critic ${criticForStep} --round ${nextRound}`,
      });
    }
    tasks.push({
      priority: tasks.length + 1,
      asset_id: item.asset_id,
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
    assets_below_target: tasks.length,
    total_assets: hallOfShame.length,
    plan: tasks,
  };
}

function submitReportToLedger(
  ledger: RankingsLedger,
  candidate: CritiqueReport,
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
  | { ok: true; report: CritiqueReport; delta: number | null; events: RepEvent[] } {
  const errors = validateReport(candidate, { validCritics, allowVaguePenalty });
  if (errors.length > 0) {
    return { ok: false, errors };
  }

  if ((ledger.reports || []).some((r) => r.id === candidate.id)) {
    return { ok: false, errors: [`Duplicate report id '${candidate.id}'`] };
  }

  if (
    candidate.penalty !== 'duplicate' &&
    (ledger.reports || []).some(
      (r) =>
        r.penalty !== 'duplicate' &&
        r.critic === candidate.critic &&
        r.asset_id === candidate.asset_id &&
        r.round === candidate.round,
    )
  ) {
    return {
      ok: false,
      errors: [
        `Duplicate round submission for (${candidate.critic}, ${candidate.asset_id}, R${candidate.round}). Pass --penalty duplicate to record spam penalty.`,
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
        { role: 'system', content: 'Return ONLY a single valid JSON object matching the requested critique schema.' },
        { role: 'user', content: spec.prompt },
      ],
    }),
  });
  if (!res.ok) {
    throw new Error(`Ollama HTTP ${res.status}: ${await res.text()}`);
  }
  const data = (await res.json()) as { message?: { content?: string } };
  return data?.message?.content || '';
}

function verifyLedgerAndSync(ledger: RankingsLedger, reportMdPath: string, hierarchy: Hierarchy): string[] {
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

  const validCritics = new Set(getCriticSpecialists(hierarchy).map((c) => c.id));
  const seenIds = new Set<string>();

  for (const r of ledger.reports) {
    if (seenIds.has(r.id)) {
      errors.push(`Duplicate report id: ${r.id}`);
    }
    seenIds.add(r.id);

    const reportErrors = validateReport(r, { validCritics, allowVaguePenalty: true });
    for (const msg of reportErrors) {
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
      errors.push(`Missing rankings markdown: ${path.relative(rootDir, reportMdPath)} (run: npm run critics:rank)`);
    } else {
      const actualMd = fs.readFileSync(reportMdPath, 'utf8');
      if (actualMd !== expectedMd) {
        errors.push(`Rankings markdown out of sync: ${path.relative(rootDir, reportMdPath)} (run: npm run critics:rank)`);
      }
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
    : path.join(rootDir, 'critics', 'rankings.json');
  const reportMdPath = typeof flags['report-md'] === 'string'
    ? path.resolve(rootDir, flags['report-md'])
    : path.join(rootDir, 'critics', 'RANKINGS.md');

  const hierarchy = loadHierarchy();
  const validCritics = new Set(getCriticSpecialists(hierarchy).map((c) => c.id));

  if (cmd === 'submit') {
    const ledger = loadLedger(rankingsPath);
    let candidate: CritiqueReport;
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
        candidate = {
          id: typeof raw.id === 'string' ? raw.id : nextReportId(ledger),
          critic: String(raw.critic ?? ''),
          asset_id: String(raw.asset_id ?? ''),
          image_path: String(raw.image_path ?? ''),
          round: typeof raw.round === 'number' ? raw.round : nextRoundForAsset(ledger, String(raw.asset_id ?? '')),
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
        const critic = typeof flags.critic === 'string' ? flags.critic : '';
        const asset = typeof flags.asset === 'string' ? flags.asset : '';
        const image = typeof flags.image === 'string' ? flags.image : '';
        const summary = typeof flags.summary === 'string' ? flags.summary : '';
        const defects = typeof flags.defects === 'string' ? flags.defects : '';
        const fixes = typeof flags.fixes === 'string' ? flags.fixes : '';
        if (!critic || !asset || !image || !flags.axes || !summary || !defects || !fixes) {
          console.error(
            'Usage: art-critic-judge submit (--file <json> | --critic <critic-*> --asset <id> --image <path> --axes "s,m,w,c,a" --summary "..." --defects "d1||d2" --fixes "f1||f2" [--round N] [--verdict V] [--tag T] [--penalty vague|duplicate])',
          );
          process.exit(1);
        }
        const axes = parseAxesString(flags.axes);
        const total = AXES.reduce((acc, a) => acc + axes[a], 0);
        const grade = gradeForScore(total).grade;
        const round = flags.round !== undefined ? Number(flags.round) : nextRoundForAsset(ledger, asset);
        candidate = {
          id: nextReportId(ledger),
          critic,
          asset_id: asset,
          image_path: image,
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
      console.error(`Critique submission REJECTED (${res.errors.length} issue(s)):`);
      for (const e of res.errors) console.error(`  - ${e}`);
      process.exit(1);
    }
    const deltaStr = res.delta === null ? 'new' : `Δ${fmtDelta(res.delta)}`;
    console.log(
      `Submitted ${res.report.id} by @${res.report.critic} -> ${res.report.asset_id} R${res.report.round}: ${res.report.total_score}/100 (${res.report.grade}, ${deltaStr})`,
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
    console.log(`Art Critic rankings updated -> ${path.relative(rootDir, reportMdPath)}`);
    console.log(`  Hall of Shame: ${hallOfShame.length} asset(s) tracked`);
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
      console.error(`Art Critic verification FAILED (${errors.length} issue(s)):`);
      for (const e of errors) console.error(`  - ${e}`);
      process.exit(1);
    }
    console.log(
      `Art Critic verification PASSED: ${ledger.reports.length} report(s), firewall intact, RANKINGS.md in sync.`,
    );
    return;
  }

  if (cmd === 'judge') {
    const asset = typeof flags.asset === 'string' ? flags.asset : '';
    const image = typeof flags.image === 'string' ? flags.image : '';
    const critic = typeof flags.critic === 'string' ? flags.critic : '';
    if (!asset || !image || !critic) {
      console.error(
        'Usage: node scripts/art-critic-judge.ts judge --asset <id> --image <path> --critic <role> [--round N] [--timeout 90s] [--dry-run] [--submit]',
      );
      process.exit(1);
    }
    if (!validCritics.has(critic)) {
      console.error(`Invalid critic '${critic}'. Allowed: ${[...validCritics].join(', ')}`);
      process.exit(1);
    }
    const ledger = loadLedger(rankingsPath);
    const round = flags.round !== undefined ? Number(flags.round) : nextRoundForAsset(ledger, asset);
    const timeout = typeof flags.timeout === 'string' ? flags.timeout : '90s';
    const spec = buildJudgeSpec({ assetId: asset, imagePath: image, critic, round, timeout });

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
      const candidate: CritiqueReport = {
        id: nextReportId(ledger),
        critic,
        asset_id: asset,
        image_path: image,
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

  console.error('Usage: node scripts/art-critic-judge.ts <submit|rank|verify|judge|loop> [flags]');
  process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
