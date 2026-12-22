import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const guardScript = path.join(rootDir, 'scripts', 'agent-hook-guard.ts');
const judgeScript = path.join(rootDir, 'scripts', 'game-critic-judge.ts');

interface GuardDecision {
  decision: 'allow' | 'deny';
  reason?: string;
}

interface HierarchyRole {
  department?: string;
  division?: string;
  independent?: boolean;
  adversarial?: boolean;
  owns: string[];
  manages: string[];
}

interface HierarchyFile {
  roles: Record<string, HierarchyRole>;
}

interface GameplayLedger {
  reports: Array<{ delta?: number }>;
}

interface LoopPlan {
  systems_below_target: number;
  plan: Array<{ system_id: string }>;
}

interface JudgeSpec {
  args: string[];
  fallback: { provider: string; model: string; think: boolean };
}

function runGuard(payload: Record<string, unknown>, role: string): GuardDecision {
  const env: NodeJS.ProcessEnv = { ...process.env, CAIRNFALL_AGENT_ROLE: role };
  const out = execFileSync(process.execPath, [guardScript], {
    cwd: rootDir,
    env,
    input: JSON.stringify(payload),
    encoding: 'utf8',
  });
  return JSON.parse(out.trim()) as GuardDecision;
}

function makeTempLedger(): {
  tmpDir: string;
  rankings: string;
  reportMd: string;
  runJudge: (args: string[]) => string;
} {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cairnfall-game-critic-'));
  const rankings = path.join(tmpDir, 'gameplay_rankings.json');
  const reportMd = path.join(tmpDir, 'GAMEPLAY_RANKINGS.md');
  const runJudge = (args: string[]): string =>
    execFileSync(
      process.execPath,
      [judgeScript, ...args, '--rankings', rankings, '--report-md', reportMd],
      { cwd: rootDir, encoding: 'utf8' },
    );
  return { tmpDir, rankings, reportMd, runJudge };
}

test('org/hierarchy.json has 36 roles including 5 gameplay critics and multiplayer/ai_opponent ownership', () => {
  const hierarchy = JSON.parse(
    fs.readFileSync(path.join(rootDir, 'org', 'hierarchy.json'), 'utf8'),
  ) as HierarchyFile;
  assert.equal(Object.keys(hierarchy.roles).length, 36);

  const cgOwns = hierarchy.roles['code-gameplay'].owns;
  assert.ok(cgOwns.includes('crates/cairnfall-sim/src/multiplayer.rs'));
  assert.ok(cgOwns.includes('crates/cairnfall-sim/src/ai_opponent.rs'));

  const expected: ReadonlyArray<readonly [string, string]> = [
    ['critic-fun', 'critics/reports/gameplay/fun/**'],
    ['critic-brutality', 'critics/reports/gameplay/brutality/**'],
    ['critic-mazing', 'critics/reports/gameplay/mazing/**'],
    ['critic-synergy', 'critics/reports/gameplay/synergy/**'],
    ['critic-multiplayer', 'critics/reports/gameplay/multiplayer/**'],
  ];
  for (const [id, own] of expected) {
    const r = hierarchy.roles[id];
    assert.ok(r, `missing ${id}`);
    assert.equal(r.department, 'art-critic');
    assert.equal(r.division, 'gameplay');
    assert.equal(r.independent, true);
    assert.equal(r.adversarial, true);
    assert.deepEqual(r.owns, [own]);
    assert.ok(hierarchy.roles['critic-manager'].manages.includes(id));
  }
});

test('agent-hook-guard enforces two-way firewall for gameplay critics and coding/art production roles', () => {
  // Gameplay critics blocked from crates/, src/, assets/, styles/, index.html, docs/art/
  const forbidden = [
    'crates/cairnfall-sim/src/sim.rs',
    'crates/cairnfall-sim/src/multiplayer.rs',
    'src/main.ts',
    'src/code/ui/multiplayer-client.ts',
    'assets/cairnfall_banner.jpg',
    'styles/main.css',
    'index.html',
    'docs/art/ART_DIRECTION.md',
  ];
  for (const rel of forbidden) {
    const res = runGuard(
      { toolCall: { id: 'gf', name: 'edit_file', args: { Path: path.join(rootDir, rel) } }, cwd: rootDir },
      'critic-brutality',
    );
    assert.equal(res.decision, 'deny', `critic-brutality must be denied ${rel}`);
    assert.match(res.reason ?? '', /firewall/i);
  }

  // Gameplay critic allowed in own dir, denied sibling dir
  const allowOwn = runGuard(
    {
      toolCall: {
        id: 'go',
        name: 'write_file',
        args: { Path: path.join(rootDir, 'critics', 'reports', 'gameplay', 'brutality', 'r1.json') },
      },
      cwd: rootDir,
    },
    'critic-brutality',
  );
  assert.equal(allowOwn.decision, 'allow');

  const denySibling = runGuard(
    {
      toolCall: {
        id: 'gs',
        name: 'write_file',
        args: { Path: path.join(rootDir, 'critics', 'reports', 'gameplay', 'fun', 'r1.json') },
      },
      cwd: rootDir,
    },
    'critic-brutality',
  );
  assert.equal(denySibling.decision, 'deny');

  // Production coding & art roles blocked from critics/**
  for (const prodRole of ['code-gameplay', 'code-engine', 'code-ui', 'coding-manager', 'art-manager', 'art-vfx']) {
    const denyCritics = runGuard(
      {
        toolCall: {
          id: 'pc',
          name: 'write_file',
          args: { Path: path.join(rootDir, 'critics', 'gameplay_rankings.json') },
        },
        cwd: rootDir,
      },
      prodRole,
    );
    assert.equal(denyCritics.decision, 'deny', `${prodRole} must be denied critics/gameplay_rankings.json`);
    assert.match(denyCritics.reason ?? '', /firewall/i);
  }
});

test('game-critic-judge rejects vague whining, short defects, and bad score sums', () => {
  const { tmpDir, runJudge } = makeTempLedger();
  try {
    assert.throws(() =>
      runJudge([
        'submit',
        '--critic', 'critic-fun',
        '--system', 'waves_act1',
        '--axes', '10,10,10,10,10',
        '--summary', 'Early game feels really soft and boring overall.',
        '--defects', 'Feels boring overall||Needs more polish and balance',
        '--fixes', 'Boost Wave 4 creep HP by +30% and cut bounty -10%||Add Ash-Hound flanker pair on Wave 3',
      ]),
    );

    assert.throws(() =>
      runJudge([
        'submit',
        '--critic', 'critic-mazing',
        '--system', 'grid_28x40',
        '--axes', '12,12,12,12,12',
        '--summary', 'Two-flue mazing loop loses tension after Wave 8.',
        '--defects', 'Too easy||Wave 9 air squad bypasses 70% of maze tiles cleanly',
        '--fixes', 'Add anti-air Beacon buff for obstacle-adjacent towers||Raise Wave 9 flanker speed by +12%',
      ]),
    );

    const badFile = path.join(tmpDir, 'bad.json');
    fs.writeFileSync(
      badFile,
      JSON.stringify({
        critic: 'critic-synergy',
        system_id: 'chimera_fusions',
        evidence: 'modules_10_suite',
        round: 1,
        axes: {
          fun_addiction: 12,
          brutality_tension: 12,
          mazing_depth: 12,
          synergy_wackiness: 12,
          multiplayer_replay: 12,
        },
        total_score: 80,
        grade: 'B',
        verdict: 'HOLD',
        summary: 'Bad sum mismatch must fail schema validation strictly.',
        defects: [
          'Chimera Scald-Boiler deals 45% less DPS than two un-fused T3 Cannon towers',
          'Prism-Dynamo chain stops at 3 targets instead of scaling past Wave 20 packs',
        ],
        fixes: [
          'Raise Scald-Boiler base damage +35% and trigger Scalding Mist every 2nd shot',
          'Bump Prism-Dynamo chain cap to 8 targets with 100% armor pierce',
        ],
      }),
    );
    assert.throws(() => runJudge(['submit', '--file', badFile]));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('game-critic-judge computes Hall of Shame order, delta reputation (+20/+100/+150/-25), verify sync, and loop plan', () => {
  const { tmpDir, rankings, reportMd, runJudge } = makeTempLedger();
  try {
    // System A Round 1: 42 (<50 -> +20 severe catch to critic-brutality)
    runJudge([
      'submit',
      '--critic', 'critic-brutality',
      '--system', 'waves_act1_pacing',
      '--evidence', 'gauntlet_20_builds',
      '--round', '1',
      '--axes', '10,6,9,10,7',
      '--summary', 'Waves 1-8 let 2 Arrow towers coast with 180 surplus Shards and zero leaks.',
      '--defects', 'Wave 4 spawns only 10 weak creeps leaving 20 Seals untouched||Wave 7 bounty overshoots T2 upgrade cost by +65 Shards',
      '--fixes', 'Bump Wave 4 HP by +28% with 2 Ash-Hound flankers at 0.35s gap||Cut Wave 5-7 passive bounty -15% and double early-send bonus to +2s/sec',
    ]);

    // System B Round 1: 63
    runJudge([
      'submit',
      '--critic', 'critic-multiplayer',
      '--system', 'versus_merc_economy',
      '--evidence', 'multiplayer_sim',
      '--round', '1',
      '--axes', '13,12,14,11,13',
      '--summary', 'Mercenary sends lack comeback catch-up after early snowball leak.',
      '--defects', 'Wave 6 rival send costs 40 Shards and deals 2x Seal pressure too early||AI opponent stops scaling income past Wave 14 in Brutal mode',
      '--fixes', 'Gate high-tier merc sends behind Wave 8+ with escalating cooldown||Give AI opponent +10% Shard interest per completed boss wave',
    ]);

    // System A Round 2: 88 (delta = +46 >= +8 -> +100, crosses >=85 -> +150 to prior critic-brutality = 270 total)
    runJudge([
      'submit',
      '--critic', 'critic-fun',
      '--system', 'waves_act1_pacing',
      '--evidence', 'gauntlet_r2',
      '--round', '2',
      '--axes', '18,18,17,18,17',
      '--summary', 'Act I pacing now spikes hard on Waves 4 and 7 with thrilling early-send tension.',
      '--defects', 'Wave 6 bounty dips 12% too sharply if player skips Shard Siphon||Single Arrow start loses 3 Seals on Heat 8 before T2 upgrade',
      '--fixes', 'Add +4 Shard wave-clear floor on Wave 6 regardless of Siphon||Reduce Arrow T2 upgrade cost by 5 Shards on Heat 8+ only',
    ]);

    // Vague penalty (-25 to critic-synergy)
    runJudge([
      'submit',
      '--critic', 'critic-synergy',
      '--system', 'relic_draft_pool',
      '--evidence', 'relics_rs',
      '--round', '1',
      '--axes', '12,12,12,12,12',
      '--summary', 'Penalized vague review recorded for critic reputation audit.',
      '--defects', 'Feels boring overall||Needs more balance',
      '--fixes', 'Add stronger relic synergies on Wave 4||Rework draft weights',
      '--penalty', 'vague',
    ]);

    runJudge(['verify']);

    const ledger = JSON.parse(fs.readFileSync(rankings, 'utf8')) as GameplayLedger;
    assert.equal(ledger.reports.length, 4);
    assert.equal(ledger.reports[2].delta, 46);

    const md = fs.readFileSync(reportMd, 'utf8');
    // Hall of Shame worst -> best: relic_draft_pool (60) -> versus_merc_economy (63) -> waves_act1_pacing (88)
    const iRelic = md.indexOf('| #1 | `relic_draft_pool`');
    const iVersus = md.indexOf('| #2 | `versus_merc_economy`');
    const iWaves = md.indexOf('| #3 | `waves_act1_pacing`');
    assert.ok(iRelic !== -1 && iVersus !== -1 && iWaves !== -1);
    assert.ok(iRelic < iVersus && iVersus < iWaves);

    assert.match(md, /#1 \| `@critic-brutality` \| Fun Warden \| \*\*270\*\*/);
    assert.match(md, /`@critic-synergy` \| On Probation \| \*\*-25\*\*/);

    const loopOut = JSON.parse(
      runJudge(['loop', '--max-rounds', '2', '--target-score', '85', '--dry-run']),
    ) as LoopPlan;
    assert.equal(loopOut.systems_below_target, 2);
    assert.equal(loopOut.plan[0].system_id, 'relic_draft_pool');
    assert.equal(loopOut.plan[1].system_id, 'versus_merc_economy');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('game-critic-judge judge --dry-run builds valid agy command with all flags before --print= and Ollama fallback', () => {
  const out = execFileSync(
    process.execPath,
    [
      judgeScript,
      'judge',
      '--system', 'waves_act1_pacing',
      '--evidence', 'gauntlet_20_builds',
      '--critic', 'critic-brutality',
      '--round', '2',
      '--dry-run',
    ],
    { cwd: rootDir, encoding: 'utf8' },
  );
  const spec = JSON.parse(out) as JudgeSpec;
  const args = spec.args;
  const idx = (flag: string): number => args.indexOf(flag);
  assert.equal(args[idx('--mode') + 1], 'plan');
  assert.ok(args.includes('--sandbox'));
  assert.equal(args[idx('--effort') + 1], 'medium');
  assert.equal(args[idx('--model') + 1], 'gemini-4-neon-medium');
  const printArg = args.find((a) => a.startsWith('--print='));
  assert.ok(printArg);
  assert.equal(args.indexOf(printArg), args.length - 1);
  assert.equal(spec.fallback.provider, 'ollama');
  assert.equal(spec.fallback.model, 'gemma4:latest');
  assert.equal(spec.fallback.think, false);
});
