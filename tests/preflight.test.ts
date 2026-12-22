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
const scoutScript = path.join(rootDir, 'scripts', 'research-scout.ts');
const bountyScript = path.join(rootDir, 'scripts', 'qa-bounty.ts');

interface GuardDecision {
  decision: 'allow' | 'deny';
  reason?: string;
}

interface HierarchyRole {
  department?: string;
  readOnly?: boolean;
  adversarial?: boolean;
  executionMode?: string;
  sandbox?: boolean;
  modelTier?: string;
  effort?: string;
  owns: string[];
  manages?: string[];
}

interface HierarchyFile {
  roles: Record<string, HierarchyRole>;
}

interface HooksFile {
  'cairnfall-hierarchy-guard'?: {
    PreToolUse?: Array<{
      hooks: Array<{ command: string }>;
    }>;
  };
}

interface BountyLedger {
  bounties: Array<{ points: number }>;
}

function runGuard(payload: Record<string, unknown>, role = ''): GuardDecision {
  const env: NodeJS.ProcessEnv = { ...process.env };
  if (role) {
    env.CAIRNFALL_AGENT_ROLE = role;
  } else {
    delete env.CAIRNFALL_AGENT_ROLE;
  }
  const out = execFileSync(process.execPath, [guardScript], {
    cwd: rootDir,
    env,
    input: JSON.stringify(payload),
    encoding: 'utf8',
  });
  return JSON.parse(out.trim()) as GuardDecision;
}

test('org/hierarchy.json includes research-manager and 5 strictly read-only scouts', () => {
  const hierarchy = JSON.parse(
    fs.readFileSync(path.join(rootDir, 'org', 'hierarchy.json'), 'utf8'),
  ) as HierarchyFile;
  const director = hierarchy.roles['studio-director'];
  assert.ok(director.manages?.includes('research-manager'));

  const researchManager = hierarchy.roles['research-manager'];
  assert.ok(researchManager);
  assert.deepEqual(researchManager.owns, ['docs/research/**']);
  assert.equal(researchManager.manages?.length, 5);

  const expectedScouts = [
    'research-td-mechanics',
    'research-mobile-ux',
    'research-rust-wasm',
    'research-sculta-3d',
    'research-local-systems',
  ];
  for (const id of expectedScouts) {
    assert.ok(researchManager.manages?.includes(id), `research-manager should manage ${id}`);
    const scout = hierarchy.roles[id];
    assert.ok(scout, `missing scout role ${id}`);
    assert.equal(scout.readOnly, true);
    assert.deepEqual(scout.owns, []);
    assert.equal(scout.executionMode, 'plan');
    assert.equal(scout.sandbox, true);
    assert.equal(scout.modelTier, 'cheap');
    assert.equal(scout.effort, 'low');
  }
});

test('agent-hook-guard denies catastrophic shell commands for any role', () => {
  const res = runGuard({
    toolCall: { id: 't1', name: 'run_command', args: { CommandLine: 'rm -rf /' } },
    cwd: rootDir,
  });
  assert.equal(res.decision, 'deny');
});

test('agent-hook-guard enforces read-only lock on Research Arm scouts', () => {
  const writeAttempt = runGuard(
    {
      toolCall: {
        id: 't2',
        name: 'write_file',
        args: { Path: path.join(rootDir, 'src', 'main.ts'), Content: '// nope' },
      },
      cwd: rootDir,
    },
    'research-td-mechanics',
  );
  assert.equal(writeAttempt.decision, 'deny');

  const mutatingCmd = runGuard(
    {
      toolCall: {
        id: 't3',
        name: 'run_command',
        args: { CommandLine: 'echo hi > docs/research/test.md' },
      },
      cwd: rootDir,
    },
    'research-td-mechanics',
  );
  assert.equal(mutatingCmd.decision, 'deny');

  const safeCmd = runGuard(
    {
      toolCall: {
        id: 't4',
        name: 'run_command',
        args: { CommandLine: 'ls -la src/' },
      },
      cwd: rootDir,
    },
    'research-td-mechanics',
  );
  assert.equal(safeCmd.decision, 'allow');
});

test('agent-hook-guard enforces per-role CODEOWNERS boundaries', () => {
  const allowedWrite = runGuard(
    {
      toolCall: {
        id: 't5',
        name: 'write_file',
        args: { Path: path.join(rootDir, 'src', 'art', 'models', 'test.ts') },
      },
      cwd: rootDir,
    },
    'art-models',
  );
  assert.equal(allowedWrite.decision, 'allow');

  const crossDeptWrite = runGuard(
    {
      toolCall: {
        id: 't6',
        name: 'write_file',
        args: { Path: path.join(rootDir, 'src', 'code', 'ui', 'controller.ts') },
      },
      cwd: rootDir,
    },
    'art-models',
  );
  assert.equal(crossDeptWrite.decision, 'deny');
  assert.match(crossDeptWrite.reason ?? '', /code-ui/);

  const noRoleWrite = runGuard({
    toolCall: {
      id: 't7',
      name: 'write_file',
      args: { Path: path.join(rootDir, 'src', 'main.ts') },
    },
    cwd: rootDir,
  });
  assert.equal(noRoleWrite.decision, 'allow');
});

test('agent-hook-guard enforces zero-JS policy on src/scripts/tests/qa', () => {
  const jsAttempt = runGuard({
    toolCall: {
      id: 'zj1',
      name: 'write_file',
      args: { Path: path.join(rootDir, 'src', 'code', 'ui', 'legacy.js'), Content: '' },
    },
    cwd: rootDir,
  });
  assert.equal(jsAttempt.decision, 'deny');
  assert.match(jsAttempt.reason ?? '', /zero-js|typescript/i);
});

test('research-scout --dry-run places all flags before --print=', () => {
  const out = execFileSync(
    process.execPath,
    [scoutScript, '--role', 'research-td-mechanics', '--prompt', 'test', '--dry-run'],
    { cwd: rootDir, encoding: 'utf8' },
  );
  const parsed = JSON.parse(out) as { args: string[] };
  const args = parsed.args;
  const idx = (flag: string): number => args.indexOf(flag);
  assert.equal(args[idx('--mode') + 1], 'plan');
  assert.ok(args.includes('--sandbox'));
  assert.equal(args[idx('--model') + 1], 'gemini-4-hydrogen-medium');
  assert.equal(args[idx('--effort') + 1], 'low');
  const printArg = args.find((a) => a.startsWith('--print='));
  assert.ok(printArg, 'expected --print=... argument');
  assert.equal(args.indexOf(printArg), args.length - 1, '--print=... must be the final argument');
});

test('.agents/hooks.json is valid JSON referencing ../scripts/agent-hook-guard.ts', () => {
  const hooks = JSON.parse(
    fs.readFileSync(path.join(rootDir, '.agents', 'hooks.json'), 'utf8'),
  ) as HooksFile;
  const groups = hooks['cairnfall-hierarchy-guard']?.PreToolUse;
  assert.ok(Array.isArray(groups) && groups.length >= 1);
  assert.equal(groups[0].hooks[0].command, 'node ../scripts/agent-hook-guard.ts');
});

test('org/hierarchy.json includes qa-manager and 5 adversarial QA specialists with zero production ownership', () => {
  const hierarchy = JSON.parse(
    fs.readFileSync(path.join(rootDir, 'org', 'hierarchy.json'), 'utf8'),
  ) as HierarchyFile;
  assert.ok(hierarchy.roles['studio-director'].manages?.includes('qa-manager'));
  const qaMgr = hierarchy.roles['qa-manager'];
  assert.ok(qaMgr && qaMgr.adversarial === true);
  assert.equal(qaMgr.manages?.length, 5);

  const forbiddenProdPrefixes = ['src/', 'crates/', 'assets/', 'styles/'];
  for (const id of ['qa-manager', ...(qaMgr.manages ?? [])]) {
    const role = hierarchy.roles[id];
    assert.ok(role && role.department === 'qa' && role.adversarial === true, `invalid QA role ${id}`);
    for (const pat of role.owns || []) {
      assert.ok(
        !forbiddenProdPrefixes.some((p) => pat.startsWith(p)) && pat !== 'index.html',
        `QA role ${id} must not own production path ${pat}`,
      );
    }
  }
});

test('agent-hook-guard enforces QA separation of powers and specialist isolation', () => {
  const denySrc = runGuard(
    {
      toolCall: { id: 'q1', name: 'write_file', args: { Path: path.join(rootDir, 'src', 'main.ts') } },
      cwd: rootDir,
    },
    'qa-sim-breaker',
  );
  assert.equal(denySrc.decision, 'deny');

  const denyRust = runGuard(
    {
      toolCall: {
        id: 'q2',
        name: 'edit_file',
        args: { Path: path.join(rootDir, 'crates', 'cairnfall-sim', 'src', 'sim.rs') },
      },
      cwd: rootDir,
    },
    'qa-sim-breaker',
  );
  assert.equal(denyRust.decision, 'deny');

  const denySiblingQa = runGuard(
    {
      toolCall: {
        id: 'q3',
        name: 'write_file',
        args: { Path: path.join(rootDir, 'qa', 'redteam', 'economy', 'hack.test.ts') },
      },
      cwd: rootDir,
    },
    'qa-sim-breaker',
  );
  assert.equal(denySiblingQa.decision, 'deny');

  const allowOwnPoC = runGuard(
    {
      toolCall: {
        id: 'q4',
        name: 'write_file',
        args: { Path: path.join(rootDir, 'qa', 'redteam', 'sim', 'poc.test.ts') },
      },
      cwd: rootDir,
    },
    'qa-sim-breaker',
  );
  assert.equal(allowOwnPoC.decision, 'allow');
});

test('qa-bounty CLI enforces scoring, anti-gaming penalties, repro requirement, and leaderboard generation', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cairnfall-qa-'));
  const ledger = path.join(tmpDir, 'bounties.json');
  const board = path.join(tmpDir, 'LEADERBOARD.md');
  const runBounty = (args: string[]): string =>
    execFileSync(process.execPath, [bountyScript, ...args, '--ledger', ledger, '--leaderboard', board], {
      cwd: rootDir,
      encoding: 'utf8',
    });

  try {
    // 1. S0 + first-blood + poc-test = 1000 + 100 + 150 = 1250
    runBounty([
      'submit',
      '--hunter', 'qa-sim-breaker',
      '--severity', 'S0',
      '--title', 'WASM OOB crash',
      '--target', 'crates/cairnfall-sim/src/wasm_abi.rs',
      '--repro', 'qa/redteam/sim/poc-oob.test.ts',
      '--tags', 'first-blood,poc-test',
    ]);
    runBounty(['triage', '--id', 'BUG-001', '--status', 'confirmed']);

    // 2. Invalid submission -> -50 penalty
    runBounty([
      'submit',
      '--hunter', 'qa-economy-exploiter',
      '--severity', 'S2',
      '--title', 'Bogus claim',
      '--target', 'src/code/engine/sim-bridge.ts',
    ]);
    runBounty(['triage', '--id', 'BUG-002', '--status', 'invalid']);

    // 3. Duplicate submission -> 0 pts
    runBounty([
      'submit',
      '--hunter', 'qa-mobile-chaos',
      '--severity', 'S1',
      '--title', 'Dup touch bug',
      '--target', 'src/code/ui/controller.ts',
      '--repro', 'qa/redteam/mobile/dup.test.ts',
    ]);
    runBounty(['triage', '--id', 'BUG-003', '--status', 'duplicate']);

    // 4. Empty repro MUST fail triage to confirmed
    runBounty([
      'submit',
      '--hunter', 'qa-render-breaker',
      '--severity', 'S1',
      '--title', 'No repro bug',
      '--target', 'src/art/renderer.ts',
    ]);
    assert.throws(() => runBounty(['triage', '--id', 'BUG-004', '--status', 'confirmed']));

    // Verify ledger + generated leaderboard
    runBounty(['verify']);
    const data = JSON.parse(fs.readFileSync(ledger, 'utf8')) as BountyLedger;
    assert.equal(data.bounties[0].points, 1250);
    assert.equal(data.bounties[1].points, -50);
    assert.equal(data.bounties[2].points, 0);

    const md = fs.readFileSync(board, 'utf8');
    assert.match(md, /#1 \| `@qa-sim-breaker` \| Cairn Shatterer \| \*\*1250\*\*/);
    assert.match(md, /`@qa-economy-exploiter` \| Penalized \| \*\*-50\*\*/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
