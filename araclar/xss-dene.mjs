#!/usr/bin/env node
/**
 * 012-D2 takip (B-1): uçtan uca XSS denemesi. Veriden gelen metinler sayfada betik çalıştırabiliyor mu?
 *
 * Önce: node araclar/sahte-fonksiyon.mjs 24323
 *       SITE_VERI_URL='http://127.0.0.1:24323/siteVerisi?zararli=1' node araclar/vercel-yerel.mjs 24321
 * Kullanım: node araclar/xss-dene.mjs [--rapor 012d-takip-xss.txt]
 * Ölçüm tarayıcı DOM'unda yapılır: zararlı metinden doğan çalışır <script>, alert içeren on* özniteliği, açılan alert;
 * ayrıca her JSON-LD bloğu JSON olarak geçerli mi. Sorun varsa çıkış kodu 1.
 */
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const KOK = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (ad, v) => { const i = process.argv.indexOf(ad); return i > -1 ? process.argv[i + 1] : v; };
const SITE = arg('--site', 'http://127.0.0.1:24321');
const RAPOR = arg('--rapor', '012d-takip-xss.txt');
const YOLLAR = ['/yilbasi.html', '/en/new-year.html', '/etkinlik/sanat-haftasi-2027', '/etkinlikler', '/en/events', '/index.html', '/rezervasyon.html?etkinlik=yilbasi-2026', '/en/booking.html'];

const b = await chromium.launch();
const satir = [];
let sorun = 0;
for (const y of YOLLAR) {
  const html = await (await fetch(SITE + y)).text();
  const p = await b.newPage();
  let alert = 0;
  p.on('dialog', async (d) => { alert++; await d.dismiss(); });
  await p.route(/googletagmanager|open-meteo/, (r) => r.fulfill({ status: 200, body: '' }));
  await p.goto(SITE + y, { waitUntil: 'networkidle' });
  // onfocus denemesi için her öğeye odak verilir
  await p.evaluate(() => document.querySelectorAll('a, button, input, [tabindex]').forEach((e) => { try { e.focus(); } catch {} }));
  await p.waitForTimeout(300);
  const dom = await p.evaluate(() => ({
    betik: [...document.scripts].filter((s) => !/json/.test(s.type) && /alert\(/.test(s.textContent)).length,
    olay: [...document.querySelectorAll('*')].filter((e) => [...e.attributes].some((a) => a.name.startsWith('on') && /alert/.test(a.value))).length,
    ld: [...document.querySelectorAll('script[type="application/ld+json"], script[type="application/json"]')].map((s) => { try { JSON.parse(s.textContent); return 'geçerli'; } catch { return 'GEÇERSİZ'; } }),
  }));
  const var_ = html.includes('alert(1)');
  if (dom.betik || dom.olay || alert || dom.ld.includes('GEÇERSİZ')) sorun++;
  satir.push(`| ${y} | ${var_ ? 'evet' : 'hayır (veri bu sayfada yok)'} | ${dom.betik} | ${dom.olay} | ${alert} | ${dom.ld.join(', ') || '-'} |`);
  await p.close();
}
await b.close();
const rapor = [
  'İş 012-D2 takip — B-1 uçtan uca XSS denemesi',
  `Tarih: ${new Date().toISOString()}   Site: ${SITE}`,
  'Veri: sahte sunucu siteVerisi?zararli=1 — etkinlik ad/özet ve tip adlarına \'</script><script>alert(1)</script>" onfocus="alert(2)\' eklenir.',
  'Ölçüm (tarayıcı DOM\'u): zararlı metinden doğan çalışır <script>, alert içeren on* özniteliği, açılan alert (öğelere odak verilerek);',
  'JSON blokları (JSON-LD ve rezervasyon istemci verisi) JSON olarak geçerli mi. Not: og:title gibi tırnaklı öznitelik',
  'değerlerinde < > ham kalır ve zararsızdır; tırnak Astro tarafından &quot; ile kaçırılır (on* özniteliği sayısı 0).',
  '',
  '| Sayfa | Zararlı metin sayfada (kaçırılmış) | Çalışır betik | on* özniteliği | alert | JSON blokları |',
  '|---|---|---|---|---|---|',
  ...satir,
  '',
  sorun ? `SORUN: ${sorun} sayfada.` : 'Sonuç: hiçbir sayfada betik çalışmadı, olay özniteliği oluşmadı; JSON blokları geçerli.',
].join('\n') + '\n';
writeFileSync(join(KOK, 'kanit', RAPOR), rapor);
console.log(rapor);
process.exit(sorun ? 1 : 0);
