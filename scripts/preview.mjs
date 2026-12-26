import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { readFile, realpath } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildMaterials } from './materials.mjs';

// A GitHub checkout has the public output but no local source bundle.
if (existsSync(new URL('../如初本然 官網製作素材包/', import.meta.url))) await buildMaterials();
const site = await realpath(fileURLToPath(new URL('../site/', import.meta.url)));
const types = {
  '.xml': 'application/xml; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.webp': 'image/webp', '.avif': 'image/avif',
  '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.png': 'image/png', '.gif': 'image/gif', '.woff2': 'font/woff2'
};
const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const target = await realpath(resolve(site, pathname === '/' ? 'index.html' : '.' + pathname));
    const type = types[extname(target)];
    if (!target.startsWith(site + sep) || !type || !['GET', 'HEAD'].includes(req.method)) {
      res.writeHead(404).end();
      return;
    }
    const data = await readFile(target);
    res.writeHead(200, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' });
    res.end(data);
  } catch {
    res.writeHead(404).end();
  }
});
server.listen(Number(process.env.PORT || 4173), '127.0.0.1', () => {
  console.log('如初本然  http://127.0.0.1:' + server.address().port + '/');
});
