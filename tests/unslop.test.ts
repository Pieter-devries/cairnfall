/**
 * Caldera Unslop & Brand Purity Gate for Cairnfall.
 * Fails if any legacy Frostmaul/Wintermaul brand terms, AI slop words,
 * or player-facing em/en-dashes leak back into shipped UI or core docs.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const ALL_CHECKED_FILES: readonly string[] = [
  'index.html',
  'src/shared/constants.ts',
  'src/code/ui/controller.ts',
  'docs/gdd/GAME_DESIGN.md',
  'docs/gdd/WAVES_32.md',
  'docs/art/ART_DIRECTION.md',
];

const PLAYER_FACING_UI_FILES: readonly string[] = [
  'index.html',
  'src/shared/constants.ts',
  'src/code/ui/controller.ts',
];

const LEGACY_BRAND_TERMS: readonly string[] = [
  // Legacy Frostmaul/Wintermaul terms
  'Frostmaul',
  'Wintermaul',
  'Ice Sanctum',
  'Frostborn',
  'Stormforge',
  'Voidspire',
  'Tesla Coil',
  'Void Obelisk',
  'Arcane Spire',
  'Glacier Citadel',
  'Mossback Trolls',
  'Shaman Warband',
  'Wyvern Flight',
  'Rift Lich',
  'Void Seraph',
  // Retired Phase-1 dry Caldera terms (allow bare "Oculum" for Obsidian Oculum / Oculum Procession)
  'Cisternwrights',
  'Coilwrights',
  'Briar-Masons',
  'Oculum Watch',
  'Bolt-Post',
  'Brine-Sluice',
  'Slag-Mortar',
  'Flue-Lens',
  'Brine Cistern',
  'Arc-Mast',
  'Briar-Crank',
  'Oculum Pillar',
  'Rivet-Guard',
  'Briar-Hulk',
  'Carapace-Matron',
  'Frenzy-Crack',
];

const AI_SLOP_WORDS: readonly string[] = [
  'delve',
  'tapestry',
  'testament',
  'vibrant',
  'crucial',
  'interplay',
  'showcase',
  'paramount',
  'pivotal',
  'nestled',
  'breathtaking',
  'groundbreaking',
  'renowned',
  'stunning',
];

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function findHits(relPath: string, terms: readonly string[]): string[] {
  const fullPath = path.join(rootDir, relPath);
  const content = fs.readFileSync(fullPath, 'utf8');
  const lines = content.split('\n');
  const hits: string[] = [];

  for (const term of terms) {
    const rx = new RegExp(`\\b${escapeRegex(term)}\\b`, 'i');
    for (let i = 0; i < lines.length; i += 1) {
      if (rx.test(lines[i])) {
        hits.push(`${relPath}:${i + 1} [${term}] ${lines[i].trim().slice(0, 100)}`);
      }
    }
  }
  return hits;
}

test('Caldera brand purity: zero legacy or retired Phase-1 terms in shipped UI and core docs', () => {
  const hits = ALL_CHECKED_FILES.flatMap((file) => findHits(file, LEGACY_BRAND_TERMS));
  assert.equal(hits.length, 0, `Legacy brand terms found:\n${hits.join('\n')}`);
});

test('Unslop gate: zero banned AI slop words in shipped UI and core docs', () => {
  const hits = ALL_CHECKED_FILES.flatMap((file) => findHits(file, AI_SLOP_WORDS));
  assert.equal(hits.length, 0, `AI slop words found:\n${hits.join('\n')}`);
});

test('Typography gate: zero em-dashes or en-dashes in player-facing UI files', () => {
  const hits: string[] = [];
  for (const relPath of PLAYER_FACING_UI_FILES) {
    const content = fs.readFileSync(path.join(rootDir, relPath), 'utf8');
    const lines = content.split('\n');
    for (let i = 0; i < lines.length; i += 1) {
      if (lines[i].includes('\u2014') || lines[i].includes('\u2013')) {
        hits.push(`${relPath}:${i + 1} ${lines[i].trim().slice(0, 100)}`);
      }
    }
  }
  assert.equal(hits.length, 0, `Em-dash/en-dash found in UI files:\n${hits.join('\n')}`);
});
