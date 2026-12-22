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
const judgeScript = path.join(rootDir, 'scripts', 'art-critic-judge.ts');

interface GuardDecision {
  decision: 'allow' | 'deny';
  reason?: string;
}

interface HierarchyRole {
  department?: string;
  independent?: boolean;
  adversarial?: boolean;
  owns: string[];
  manages: string[];
}

interface HierarchyFile {
  roles: Record<string, HierarchyRole>;
}

interface ArtLedger {
  reports: Array<{ delta?: number }>;
}

interface LoopPlan {
  assets_below_target: number;
  plan: Array<{ asset_id: string; rounds: unknown[] }>;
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
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cairnfall-critic-'));
  const rankings = path.join(tmpDir, 'rankings.json');
  const reportMd = path.join(tmpDir, 'RANKINGS.md');
  const runJudge = (args: string[]): string =>
    execFileSync(
      process.execPath,
      [judgeScript, ...args, '--rankings', rankings, '--report-md', reportMd],
      { cwd: rootDir, encoding: 'utf8' },
    );
  return { tmpDir, rankings, reportMd, runJudge };
}

test('org/hierarchy.json includes art-critic department with 1 manager + 10 critics (36 roles total)', () => {
  const hierarchy = JSON.parse(
    fs.readFileSync(path.join(rootDir, 'org', 'hierarchy.json'), 'utf8'),
  ) as HierarchyFile;
  const roleCount = Object.keys(hierarchy.roles).length;
  assert.equal(roleCount, 36);
  assert.ok(hierarchy.roles['studio-director'].manages.includes('critic-manager'));
  assert.ok(hierarchy.roles['code-gameplay'].owns.includes('crates/cairnfall-sim/src/modules/**'));

  const mgr = hierarchy.roles['critic-manager'];
  assert.equal(mgr.department, 'art-critic');
  assert.equal(mgr.independent, true);
  assert.equal(mgr.adversarial, true);
  assert.equal(mgr.manages.length, 10);
  assert.deepEqual(mgr.owns, [
    'critics/CRITIC_CHARTER.md',
    'critics/critique_report.schema.json',
    'critics/rankings.json',
    'critics/RANKINGS.md',
    'critics/GAMEPLAY_CRITIC_CHARTER.md',
    'critics/gameplay_report.schema.json',
    'critics/gameplay_rankings.json',
    'critics/GAMEPLAY_RANKINGS.md',
  ]);
});

test('agent-hook-guard enforces hard two-way firewall between art-critic and art/production', () => {
  const criticForbiddenTargets = [
    'src/art/renderer.ts',
    'src/main.ts',
    'crates/cairnfall-sim/src/sim.rs',
    'assets/models/tower_arc.glb',
    'styles/main.css',
    'index.html',
    'docs/art/ART_DIRECTION.md',
  ];

  for (const rel of criticForbiddenTargets) {
    const res = runGuard(
      {
        toolCall: { id: 'cf', name: 'edit_file', args: { Path: path.join(rootDir, rel) } },
        cwd: rootDir,
      },
      'critic-lighting',
    );
    assert.equal(res.decision, 'deny', `critic-lighting must be denied ${rel}`);
    assert.match(res.reason ?? '', /firewall/i);
  }

  // Critic allowed to write inside own report folder
  const allowOwn = runGuard(
    {
      toolCall: {
        id: 'ca',
        name: 'write_file',
        args: { Path: path.join(rootDir, 'critics', 'reports', 'lighting', 'r1.json') },
      },
      cwd: rootDir,
    },
    'critic-lighting',
  );
  assert.equal(allowOwn.decision, 'allow');

  // Critic blocked from sibling critic report folder
  const denySibling = runGuard(
    {
      toolCall: {
        id: 'cs',
        name: 'write_file',
        args: { Path: path.join(rootDir, 'critics', 'reports', 'silhouette', 'r1.json') },
      },
      cwd: rootDir,
    },
    'critic-lighting',
  );
  assert.equal(denySibling.decision, 'deny');

  // Art creators blocked from EVERY path under critics/**
  for (const artRole of ['art-manager', 'art-background', 'art-models', 'art-vfx']) {
    const denyCritics = runGuard(
      {
        toolCall: {
          id: 'ac',
          name: 'write_file',
          args: { Path: path.join(rootDir, 'critics', 'rankings.json') },
        },
        cwd: rootDir,
      },
      artRole,
    );
    assert.equal(denyCritics.decision, 'deny', `${artRole} must be denied critics/rankings.json`);
    assert.match(denyCritics.reason ?? '', /firewall/i);
  }
});

test('art-critic-judge rejects vague whining, short defects, and bad score sums', () => {
  const { tmpDir, runJudge } = makeTempLedger();
  try {
    // 1. Vague whining must fail
    assert.throws(() =>
      runJudge([
        'submit',
        '--critic', 'critic-lighting',
        '--asset', 'tower_brine',
        '--image', 'assets/cairnfall_banner.jpg',
        '--axes', '10,10,10,10,10',
        '--summary', 'This tower looks really bad and unpolished in the scene.',
        '--defects', 'The lighting looks really bad and ugly||Needs more polish everywhere',
        '--fixes', 'Add brighter moonlight rim on copper coil housing||Raise contact AO ring under limestone base plinth',
      ]),
    );

    // 2. Too-short defect (<15 chars) must fail
    assert.throws(() =>
      runJudge([
        'submit',
        '--critic', 'critic-silhouette',
        '--asset', 'tower_brine',
        '--image', 'assets/cairnfall_banner.jpg',
        '--axes', '10,10,10,10,10',
        '--summary', 'Silhouette disappears completely against the dark north cliff wall.',
        '--defects', 'Too dark||Base plinth lacks any contact AO shadow ring on limestone tile',
        '--fixes', 'Widen turret silhouette shoulder plates by 18%||Add crisp rim highlight along upper basalt crest',
      ]),
    );

    // 3. Score sum mismatch via --file must fail
    const badFile = path.join(tmpDir, 'bad-sum.json');
    fs.writeFileSync(
      badFile,
      JSON.stringify({
        critic: 'critic-lighting',
        asset_id: 'tower_brine',
        image_path: 'assets/cairnfall_banner.jpg',
        round: 1,
        axes: {
          silhouette_craft: 10,
          material_lighting: 10,
          world_cohesion: 10,
          clarity_readability: 10,
          aaa_wow_factor: 10,
        },
        total_score: 77,
        grade: 'B',
        verdict: 'HOLD',
        summary: 'Mismatched total_score must be rejected by strict schema validation.',
        defects: [
          'Upper brass collar lacks rim light along north basalt edge',
          'Base plinth floats slightly above limestone tile with no AO seam',
        ],
        fixes: [
          'Boost rim specular along upper brass collar by 0.25 intensity',
          'Bake soft contact AO disc (0.45m radius) under base plinth',
        ],
      }),
    );
    assert.throws(() => runJudge(['submit', '--file', badFile]));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('art-critic-judge computes Hall of Shame order, delta reputation (+20/+100/+150/-25), duplicates, and verify sync', () => {
  const { tmpDir, rankings, reportMd, runJudge } = makeTempLedger();
  try {
    // Asset A Round 1: score 42 (<50 -> +20 first-catch severe to critic-lighting)
    runJudge([
      'submit',
      '--critic', 'critic-lighting',
      '--asset', 'tower_arc_crown',
      '--image', 'renders/arc_r1.png',
      '--round', '1',
      '--axes', '10,6,9,10,7',
      '--summary', 'Flat mid-grey shading flattens copper coils against the north basalt cliff.',
      '--defects', 'Upper copper coil at (+0.2, 1.1) merges into basalt cliff shadow||Base plinth has zero contact AO seam on limestone tile',
      '--fixes', 'Add cool moonlight rim light (+20%) along coil crown edge||Bake contact AO disc (0.45m radius, 0.35 opacity) under plinth',
    ]);

    // Asset B Round 1: score 62 (mid score -> NOT first-catch <50)
    runJudge([
      'submit',
      '--critic', 'critic-environment',
      '--asset', 'plateau_north_wall',
      '--image', 'renders/wall_r1.png',
      '--round', '1',
      '--axes', '13,12,11,14,12',
      '--summary', 'Basalt cliff wall reads as boxy slabs with weak horizon haze separation.',
      '--defects', 'North cliff ridge seam shows hard horizontal cut at top edge||Horizon fog wash clips abruptly behind left flue spire',
      '--fixes', 'Break cliff skyline with jagged asymmetric basalt spire clusters||Extend violet horizon gradient fade 12m past north flue gate',
    ]);

    // Asset A Round 2: score 86 (delta = +44 >= +8 -> +100 verified improvement, crosses >=85 -> +150 breakthrough to prior critic-lighting!)
    runJudge([
      'submit',
      '--critic', 'critic-vfx-juice',
      '--asset', 'tower_arc_crown',
      '--image', 'renders/arc_r2.png',
      '--round', '2',
      '--axes', '18,17,17,17,17',
      '--summary', 'Strong rim separation and brine arc punch push tower into Studio Benchmark.',
      '--defects', 'Secondary arc spark trail fades slightly late over right tile seam||Tiny specular alias flickers on lower iron rivet ring',
      '--fixes', 'Trim arc spark lifetime from 0.42s to 0.28s for crisp snap||Raise lower iron rivet ring roughness by +0.08 to kill aliasing',
    ]);

    // Duplicate round submission without --penalty duplicate MUST fail
    assert.throws(() =>
      runJudge([
        'submit',
        '--critic', 'critic-lighting',
        '--asset', 'tower_arc_crown',
        '--image', 'renders/arc_r1_dup.png',
        '--round', '1',
        '--axes', '10,6,9,10,7',
        '--summary', 'Duplicate round 1 submission attempting to game critic reputation points.',
        '--defects', 'Upper copper coil at (+0.2, 1.1) merges into basalt cliff shadow||Base plinth has zero contact AO seam on limestone tile',
        '--fixes', 'Add cool moonlight rim light (+20%) along coil crown edge||Bake contact AO disc (0.45m radius, 0.35 opacity) under plinth',
      ]),
    );

    // Flagged vague penalty (-25 to critic-ui-ux)
    runJudge([
      'submit',
      '--critic', 'critic-ui-ux',
      '--asset', 'hud_mobile_dock',
      '--image', 'renders/hud_r1.png',
      '--round', '1',
      '--axes', '12,12,12,12,12',
      '--summary', 'Penalized vague review recorded for governance audit tracking.',
      '--defects', 'Looks bad overall||Needs more polish',
      '--fixes', 'Make the UI clearer||Improve button margins',
      '--penalty', 'vague',
    ]);

    // Verify ledger & RANKINGS.md sync
    runJudge(['verify']);

    const ledger = JSON.parse(fs.readFileSync(rankings, 'utf8')) as ArtLedger;
    assert.equal(ledger.reports.length, 4);
    assert.equal(ledger.reports[2].delta, 44);

    const md = fs.readFileSync(reportMd, 'utf8');
    // Hall of Shame must put worst asset first: hud_mobile_dock (60) -> plateau_north_wall (62) -> tower_arc_crown (86)
    const idxHud = md.indexOf('| #1 | `hud_mobile_dock`');
    const idxWall = md.indexOf('| #2 | `plateau_north_wall`');
    const idxArc = md.indexOf('| #3 | `tower_arc_crown`');
    assert.ok(idxHud !== -1 && idxWall !== -1 && idxArc !== -1, 'Expected all 3 assets in Hall of Shame');
    assert.ok(idxHud < idxWall && idxWall < idxArc, 'Hall of Shame must be sorted worst -> best');

    // Critic Reputation: critic-lighting = +20 (first catch <50) + +100 (delta +44) + +150 (breakthrough >=85) = +270
    assert.match(md, /#1 \| `@critic-lighting` \| Eye of Caldera \| \*\*270\*\*/);
    // critic-ui-ux = -25 (vague penalty)
    assert.match(md, /`@critic-ui-ux` \| On Probation \| \*\*-25\*\*/);

    // Loop plan must target assets < 85 (hud_mobile_dock 60 and plateau_north_wall 62, NOT tower_arc_crown 86)
    const loopOut = JSON.parse(
      runJudge(['loop', '--max-rounds', '2', '--target-score', '85', '--dry-run']),
    ) as LoopPlan;
    assert.equal(loopOut.assets_below_target, 2);
    assert.equal(loopOut.plan[0].asset_id, 'hud_mobile_dock');
    assert.equal(loopOut.plan[1].asset_id, 'plateau_north_wall');
    assert.equal(loopOut.plan[0].rounds.length, 2);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('art-critic-judge judge --dry-run builds valid agy command with all flags before --print= and Ollama fallback', () => {
  const out = execFileSync(
    process.execPath,
    [
      judgeScript,
      'judge',
      '--asset', 'tower_arc_crown',
      '--image', 'assets/cairnfall_banner.jpg',
      '--critic', 'critic-lighting',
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
  assert.ok(printArg, 'Expected --print=<prompt>');
  assert.equal(args.indexOf(printArg), args.length - 1, '--print= must be the final arg');
  assert.equal(spec.fallback.provider, 'ollama');
  assert.equal(spec.fallback.model, 'gemma4:latest');
  assert.equal(spec.fallback.think, false);
});
