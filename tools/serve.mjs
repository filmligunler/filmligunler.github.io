// Bilgisayarda denemek için: node tools/serve.mjs
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
const root = resolve(import.meta.dirname, '..');
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
createServer(async (q, s) => {
  try {
    const p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    const file = resolve(root, '.' + (p.endsWith('/') ? p + 'index.html' : p));
    if (!file.startsWith(root + sep)) throw 0;
    const body = await readFile(file);
    s.writeHead(200, { 'content-type': (types[extname(file)] || 'application/octet-stream') + '; charset=utf-8', 'cache-control': 'no-store' }).end(body);
  } catch { s.writeHead(404).end('Bulunamadı'); }
}).listen(5173, '127.0.0.1', () => console.log('http://localhost:5173'));
