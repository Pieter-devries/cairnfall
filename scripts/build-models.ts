#!/usr/bin/env node
/**
 * Compiles all declarative Forma-Pipe / Sculta-Pipe scripts in src/art/models/sculta/*.sculta
 * into binary glTF 2.0 (.glb) assets under assets/models/.
 *
 * Engine selection:
 *   --engine sculta : Forces upstream Sculta CLI (`sculta` or `npx sculta-3d` / `npx forma-3d`).
 *   --engine forge  : Uses the built-in zero-dependency Rust compiler (`crates/cairnfall-forge`).
 *   (default auto)  : Uses upstream `sculta` CLI if installed on PATH, otherwise `cairnfall-forge`.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

interface ManifestModelEntry {
  file: string;
  bytes: number;
  compiler: string;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const scultaDir = path.join(rootDir, 'src', 'art', 'models', 'sculta');
const outDir = path.join(rootDir, 'assets', 'models');

const args = process.argv.slice(2);
const engineIdx = args.indexOf('--engine');
const requestedEngine = engineIdx !== -1 ? args[engineIdx + 1] : 'auto';

function hasBinary(cmd: string): boolean {
  const res = spawnSync('which', [cmd], { stdio: 'ignore' });
  return res.status === 0;
}

function buildWithScultaCli(binName: string): void {
  fs.mkdirSync(outDir, { recursive: true });
  const files = fs
    .readdirSync(scultaDir)
    .filter((f) => f.endsWith('.sculta'))
    .sort();
  const manifestModels: Record<string, ManifestModelEntry> = {};

  for (const file of files) {
    const stem = path.basename(file, '.sculta');
    const srcPath = path.join(scultaDir, file);
    const glbPath = path.join(outDir, `${stem}.glb`);
    const res = spawnSync(
      binName,
      ['eval', srcPath, '--scene', '--strict', '--out', glbPath],
      { cwd: rootDir, encoding: 'utf8' },
    );
    if (res.status !== 0) {
      console.error(`sculta failed on ${file}:\n${res.stderr || res.stdout}`);
      process.exit(res.status || 1);
    }
    const stat = fs.statSync(glbPath);
    manifestModels[stem] = {
      file: `assets/models/${stem}.glb`,
      bytes: stat.size,
      compiler: binName,
    };
  }

  fs.writeFileSync(
    path.join(outDir, 'manifest.json'),
    JSON.stringify({ compiler: binName, count: files.length, models: manifestModels }, null, 2) + '\n',
  );
  console.log(`Built ${files.length} GLB models via upstream ${binName}.`);
}

function buildWithRustForge(): void {
  const res = spawnSync(
    'cargo',
    ['run', '--release', '-p', 'cairnfall-forge', '--', 'batch', scultaDir, outDir],
    { cwd: rootDir, stdio: 'inherit' },
  );
  if (res.status !== 0) {
    process.exit(res.status || 1);
  }
}

if (requestedEngine === 'sculta') {
  if (hasBinary('sculta')) {
    buildWithScultaCli('sculta');
  } else if (hasBinary('forma')) {
    buildWithScultaCli('forma');
  } else {
    console.error(
      'Upstream `sculta` / `forma` CLI not found on PATH. Install via `npm i -g sculta-3d` or `cargo install sculta`, or run `npm run build:models` to use the built-in Rust cairnfall-forge compiler.',
    );
    process.exit(1);
  }
} else if (requestedEngine === 'forge') {
  buildWithRustForge();
} else {
  if (hasBinary('sculta')) {
    buildWithScultaCli('sculta');
  } else {
    buildWithRustForge();
  }
}
