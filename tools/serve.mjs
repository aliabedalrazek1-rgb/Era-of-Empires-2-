// Minimal static file server for local play and testing: node tools/serve.mjs [port] [--hook]
// --hook serves index.html with the profiler's test additions (an eval hook into the game and a seedable Math.random). Testing only.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.argv.find(a => /^\d+$/.test(a))) || 8080, hook = process.argv.includes('--hook');
const { instrument } = hook ? await import('./perf.mjs') : {};
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.css': 'text/css' };
http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/') p = '/index.html';
  const f = path.join(root, p);
  if (!f.startsWith(root)) { res.writeHead(403); return res.end() }
  fs.readFile(f, (err, data) => {
    if (err) { res.writeHead(404); return res.end('not found') }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(hook && p === '/index.html' ? instrument(data.toString('utf8')) : data);
  });
}).listen(port, () => console.log(`Era of Empires at http://localhost:${port}`));
