#!/usr/bin/env node
/**
 * 012-C: Vercel derleme çıktısını (.vercel/output, Build Output API v3) yerelde çalıştıran küçük sunucu.
 * Vercel'e ya da `vercel` komutuna gerek yoktur; yalnız karşılaştırma ve ekran görüntüsü için.
 *
 * Kullanım:  SITE_VERI_URL=http://127.0.0.1:24323/siteVerisi.json node araclar/vercel-yerel.mjs [port]
 * Varsayılan port 24321. Yalnız 127.0.0.1'e bağlanır.
 *
 * config.json'daki rotalar sırayla uygulanır: başlık kuralları, "filesystem" (static/ altındaki dosyalar,
 * klasörde index.html), sonra src/dest kuralları. dest bir işleve (/_isr, _render) gidiyorsa o işlevin
 * entry.mjs'i (Vercel'in Node başlatıcısı gibi) `default.fetch(Request)` ile çağrılır. ISR önbelleği taklit
 * edilmez: her istek yeniden üretilir (önbellek süresi yanıtta x-yerel-isr başlığıyla gösterilir).
 */
import { createServer } from 'node:http';
import { readFileSync, statSync, existsSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Readable } from 'node:stream';

const KOK = resolve(fileURLToPath(new URL('..', import.meta.url)), '.vercel/output');
const STATIK = join(KOK, 'static');
const PORT = Number(process.argv[2] || 24321);
const config = JSON.parse(readFileSync(join(KOK, 'config.json'), 'utf8'));
const TUR = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.mp4': 'video/mp4', '.woff2': 'font/woff2',
};

const islevler = new Map();
async function islev(ad) {
  if (!islevler.has(ad)) {
    const dizin = join(KOK, 'functions', `${ad}.func`);
    const vc = JSON.parse(readFileSync(join(dizin, '.vc-config.json'), 'utf8'));
    const mod = await import(pathToFileURL(join(dizin, vc.handler)).href);
    const isrYolu = join(KOK, 'functions', `${ad}.prerender-config.json`);
    const isr = existsSync(isrYolu) ? JSON.parse(readFileSync(isrYolu, 'utf8')) : null;
    islevler.set(ad, { mod: mod.default, isr });
  }
  return islevler.get(ad);
}

function statikDosya(yol) {
  let p = decodeURIComponent(yol);
  if (p.endsWith('/')) p += 'index.html';
  const dosya = normalize(join(STATIK, p));
  if (dosya !== STATIK && !dosya.startsWith(STATIK + sep)) return null;
  try {
    const st = statSync(dosya);
    return st.isFile() ? dosya : null;
  } catch {
    return null;
  }
}

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const ekBasliklar = {};
    for (const r of config.routes) {
      if (r.handle === 'filesystem') {
        const dosya = statikDosya(url.pathname);
        if (dosya) {
          const govde = readFileSync(dosya);
          res.writeHead(200, { ...ekBasliklar, 'content-type': TUR[extname(dosya).toLowerCase()] || 'application/octet-stream', 'content-length': govde.length });
          res.end(req.method === 'HEAD' ? undefined : govde);
          return;
        }
        continue;
      }
      if (!r.src) continue;
      const m = url.pathname.match(new RegExp(r.src));
      if (!m) continue;
      if (r.headers) Object.assign(ekBasliklar, r.headers);
      if (r.continue) continue;
      if (r.status && !r.dest) { res.writeHead(r.status, ekBasliklar).end(); return; }
      if (!r.dest) continue;
      const hedef = r.dest.replace(/\$(\d+)/g, (_x, i) => encodeURIComponent(m[Number(i)] ?? ''));
      const hu = new URL(hedef.startsWith('/') ? hedef : '/' + hedef, url);
      const ad = hu.pathname.replace(/^\//, '');
      if (!existsSync(join(KOK, 'functions', `${ad}.func`))) continue;
      const { mod, isr } = await islev(ad);
      // Vercel ISR işlevine özgün adres yerine dest adresi gider (x_astro_path ile); _render'a özgün adres.
      const istekUrl = isr ? new URL(hu.pathname + hu.search, url) : url;
      if (!isr) for (const [k, v] of url.searchParams) istekUrl.searchParams.set(k, v);
      const istek = new Request(istekUrl, { method: req.method, headers: req.headers });
      const yanit = await mod.fetch(istek);
      const basliklar = { ...ekBasliklar, 'x-yerel-islev': ad };
      if (isr) basliklar['x-yerel-isr'] = `expiration=${isr.expiration}`;
      yanit.headers.forEach((v, k) => { basliklar[k] = v; });
      res.writeHead(yanit.status, basliklar);
      if (yanit.body && req.method !== 'HEAD') Readable.fromWeb(yanit.body).pipe(res);
      else res.end();
      return;
    }
    res.writeHead(404, { 'content-type': 'text/plain' }).end('404');
  } catch (e) {
    console.error(e);
    res.writeHead(500, { 'content-type': 'text/plain' }).end(String(e?.stack || e));
  }
}).listen(PORT, '127.0.0.1', () => console.log(`vercel-yerel: ${KOK} -> http://127.0.0.1:${PORT}/  (SITE_VERI_URL=${process.env.SITE_VERI_URL || '(yok)'})`));
