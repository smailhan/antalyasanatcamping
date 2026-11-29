#!/usr/bin/env node
/**
 * Bağımlılıksız küçük statik sunucu (karşılaştırma için eski siteyi açar).
 * Kullanım: node araclar/statik-sunucu.mjs <klasör> <port>
 * Yalnız 127.0.0.1'e bağlanır. Klasör adresleri (/, /en/) index.html'e gider.
 */
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';

const KOK = resolve(process.argv[2] || '.');
const PORT = Number(process.argv[3] || 24322);
const TUR = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.mp4': 'video/mp4', '.woff2': 'font/woff2',
};

createServer((req, res) => {
  let yol = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (yol.endsWith('/')) yol += 'index.html';
  const dosya = normalize(join(KOK, yol));
  if (dosya !== KOK && !dosya.startsWith(KOK + sep)) { res.writeHead(403).end(); return; }
  let st;
  try { st = statSync(dosya); } catch { res.writeHead(404, { 'content-type': 'text/plain' }).end('404'); return; }
  if (st.isDirectory()) { res.writeHead(301, { location: yol + '/' }).end(); return; }
  res.writeHead(200, { 'content-type': TUR[extname(dosya).toLowerCase()] || 'application/octet-stream', 'content-length': st.size });
  if (req.method === 'HEAD') { res.end(); return; }
  createReadStream(dosya).pipe(res);
}).listen(PORT, '127.0.0.1', () => console.log(`statik: ${KOK} -> http://127.0.0.1:${PORT}/`));
