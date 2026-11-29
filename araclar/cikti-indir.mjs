#!/usr/bin/env node
/**
 * 012-C: çalışan yeni siteden (araclar/vercel-yerel.mjs) 8 eski adresi, sitemap.xml ve robots.txt'yi bir klasöre
 * indirir; böylece seo-karsilastir.mjs sunucuda üretilen sayfaları da (yilbasi.html, en/new-year.html) dosya
 * gibi karşılaştırabilir.
 *
 * Kullanım: node araclar/cikti-indir.mjs <taban-url> <klasör>
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const [taban = 'http://127.0.0.1:24321', klasor = 'cikti'] = process.argv.slice(2);
const YOLLAR = [
  'index.html', 'adrasan.html', 'iletisim.html', 'yilbasi.html',
  'en/index.html', 'en/adrasan.html', 'en/contact.html', 'en/new-year.html',
  'sitemap.xml', 'robots.txt',
];
let hata = 0;
for (const y of YOLLAR) {
  const r = await fetch(`${taban}/${y}`);
  const b = Buffer.from(await r.arrayBuffer());
  const hedef = join(resolve(klasor), y);
  mkdirSync(dirname(hedef), { recursive: true });
  writeFileSync(hedef, b);
  console.log(`${String(r.status).padEnd(4)} ${y.padEnd(18)} ${b.length} bayt  ${r.headers.get('x-yerel-islev') ? `(işlev: ${r.headers.get('x-yerel-islev')} ${r.headers.get('x-yerel-isr') || ''})` : '(statik)'}`);
  if (r.status !== 200) hata++;
}
process.exit(hata ? 1 : 0);
