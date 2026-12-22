#!/usr/bin/env node
/**
 * Zero-dependency static dev server for Cairnfall.
 * Serves compiled TypeScript ES modules (dist/app/), Rust WASM (application/wasm),
 * and Forma/Sculta GLB models (model/gltf-binary), with WebSocket multiplayer on /ws.
 * Owned by @coding-manager.
 */

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { attachMultiplayerServer } from './multiplayer-server.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

export const MIME_TYPES: Readonly<Record<string, string>> = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.ts': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.sculta': 'text/plain; charset=utf-8',
});

const GZIP_EXTS = new Set(['.glb', '.wasm', '.js', '.mjs', '.css', '.html', '.json', '.svg']);

export function createDevServer(baseDir: string = rootDir): http.Server {
  const normalizedBase = path.resolve(baseDir);
  const basePrefix = normalizedBase.endsWith(path.sep) ? normalizedBase : normalizedBase + path.sep;

  return http.createServer((req, res) => {
    let relPath: string;
    try {
      const reqUrl = new URL(req.url || '/', 'http://localhost');
      relPath = decodeURIComponent(reqUrl.pathname);
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain' });
      res.end('Bad Request');
      return;
    }
    if (relPath === '/') relPath = '/index.html';
    if (relPath === '/favicon.ico') {
      res.writeHead(204, { 'Cache-Control': 'public, max-age=86400' });
      res.end();
      return;
    }

    const resolved = path.resolve(normalizedBase, '.' + relPath);
    if (resolved !== normalizedBase && !resolved.startsWith(basePrefix)) {
      res.writeHead(403, { 'Content-Type': 'text/plain' });
      res.end('Forbidden');
      return;
    }

    fs.readFile(resolved, (err, data) => {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Not Found');
        return;
      }
      const ext = path.extname(resolved).toLowerCase();
      const isStaticCacheable =
        relPath.startsWith('/node_modules/') ||
        relPath.startsWith('/assets/models/') ||
        relPath.startsWith('/assets/textures/');
      const isFreshBuildArtifact =
        relPath.startsWith('/dist/app/') ||
        relPath === '/dist/cairnfall_sim.wasm' ||
        ext === '.html';
      const headers: http.OutgoingHttpHeaders = {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': isStaticCacheable && !isFreshBuildArtifact ? 'public, max-age=3600' : 'no-cache',
      };
      const acceptEnc = String(req.headers['accept-encoding'] || '');
      if (GZIP_EXTS.has(ext) && acceptEnc.includes('gzip') && data.length > 512) {
        zlib.gzip(data, { level: 6 }, (gzErr, gzData) => {
          if (gzErr) {
            res.writeHead(200, headers);
            res.end(data);
            return;
          }
          res.writeHead(200, {
            ...headers,
            'Content-Encoding': 'gzip',
            Vary: 'Accept-Encoding',
          });
          res.end(gzData);
        });
        return;
      }
      res.writeHead(200, headers);
      res.end(data);
    });
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4173);
  const host = process.env.HOST || '127.0.0.1';
  const server = createDevServer(rootDir);
  if (process.env.DISABLE_WS !== '1') {
    attachMultiplayerServer(server);
  }
  server.listen(port, host, () => {
    console.log(`Cairnfall dev server running at http://${host}:${port}`);
  });
}
