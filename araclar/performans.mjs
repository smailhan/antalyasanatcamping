#!/usr/bin/env node
/**
 * Kaba performans karşılaştırması: eski site ile yeni dist/ çıktısı.
 *
 * Adil olsun diye iki taraf da AYNI sunucuyla açılmalı (sıkıştırmasız, araclar/statik-sunucu.mjs):
 *   node araclar/statik-sunucu.mjs ../camping-eski-html-site-2026-11-28 24322
 *   node araclar/statik-sunucu.mjs dist 24321
 * Kullanım: node araclar/performans.mjs [--tekrar 3] [--lighthouse <lighthouse-cli yolu>]
 *
 * Playwright ölçümü (her sayfa x 1440/390, boş önbellek, --tekrar kez; süreler medyan):
 *   istek sayısı, aktarılan bayt (yerel / dış), DOMContentLoaded, load, LCP.
 * Lighthouse (verilirse): performans puanı, FCP, LCP, TBT, CLS, toplam bayt — masaüstü ve mobil.
 * Dış servisler: Google Analytics boş döner, open-meteo sabit değer döner (ölçüm analitiğe isabet göndermesin);
 * Lighthouse'ta aynı adresler engellenir. Fontlar, Unsplash görselleri ve harita gerçek ağdan gelir.
 * Çıktı: kanit/012a-performans.txt
 */
import { chromium } from 'playwright';
import { writeFileSync, readFileSync, mkdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const KOK = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (ad, v) => { const i = process.argv.indexOf(ad); return i > -1 ? process.argv[i + 1] : v; };
const ESKI = arg('--eski', 'http://127.0.0.1:24322');
const YENI = arg('--yeni', 'http://127.0.0.1:24321');
const TEKRAR = Number(arg('--tekrar', 3));
const LH = arg('--lighthouse', null);
const SAYFALAR = ['index.html', 'adrasan.html', 'iletisim.html', 'yilbasi.html', 'en/index.html', 'en/adrasan.html', 'en/contact.html', 'en/new-year.html'];
const GENISLIKLER = [{ w: 1440, h: 900, mobil: false }, { w: 390, h: 844, mobil: true }];
const medyan = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const kb = (b) => `${(b / 1024).toFixed(0)} KB`;

async function olc(browser, taban, yol, g) {
  const context = await browser.newContext({ viewport: { width: g.w, height: g.h }, isMobile: g.mobil, hasTouch: g.mobil, deviceScaleFactor: 1 });
  await context.route(/googletagmanager\.com|google-analytics\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  await context.route(/api\.open-meteo\.com/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"current":{"temperature_2m":18}}' }));
  const page = await context.newPage();
  const istekler = [];
  page.on('requestfinished', async (req) => {
    const s = await req.sizes().catch(() => null);
    istekler.push({ url: req.url(), bayt: s ? s.responseBodySize + s.responseHeadersSize : 0 });
  });
  await page.goto(`${taban}/${yol}`, { waitUntil: 'load' });
  await page.waitForLoadState('networkidle').catch(() => {});
  const z = await page.evaluate(() => new Promise((res) => {
    let lcp = 0;
    new PerformanceObserver((l) => { for (const e of l.getEntries()) lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
    setTimeout(() => {
      const n = performance.getEntriesByType('navigation')[0];
      res({ dcl: n.domContentLoadedEventEnd, load: n.loadEventEnd, lcp });
    }, 300);
  }));
  await context.close();
  const yerel = istekler.filter((i) => i.url.startsWith(taban));
  return {
    istek: istekler.length, yerelIstek: yerel.length,
    bayt: istekler.reduce((t, i) => t + i.bayt, 0), yerelBayt: yerel.reduce((t, i) => t + i.bayt, 0), ...z,
  };
}

const L = [];
L.push('İş 012-A — Kaba performans karşılaştırması');
L.push(`Tarih: ${new Date().toISOString()}   Eski: ${ESKI}   Yeni: ${YENI}   tekrar: ${TEKRAR} (süreler medyan)`);
L.push('İki taraf aynı sıkıştırmasız statik sunucudan; boş önbellek; GA ve open-meteo taklit. Bayt = yanıt gövdesi + başlık.');
L.push('');
L.push('## Playwright ölçümü');
L.push('| Sayfa | Gen. | İstek (yerel) eski → yeni | Ağırlık (yerel) eski → yeni | DCL ms eski → yeni | load ms eski → yeni | LCP ms eski → yeni |');
L.push('|---|---|---|---|---|---|---|');
const browser = await chromium.launch();
const toplam = { eski: { istek: 0, bayt: 0 }, yeni: { istek: 0, bayt: 0 } };
for (const yol of SAYFALAR) {
  for (const g of GENISLIKLER) {
    const r = { eski: [], yeni: [] };
    for (let i = 0; i < TEKRAR; i++) {
      r.eski.push(await olc(browser, ESKI, yol, g));
      r.yeni.push(await olc(browser, YENI, yol, g));
    }
    const m = (taraf, k) => medyan(r[taraf].map((x) => x[k]));
    for (const t of ['eski', 'yeni']) { toplam[t].istek += m(t, 'istek'); toplam[t].bayt += m(t, 'bayt'); }
    L.push(`| ${yol} | ${g.w} | ${m('eski', 'istek')} (${m('eski', 'yerelIstek')}) → ${m('yeni', 'istek')} (${m('yeni', 'yerelIstek')}) | ${kb(m('eski', 'bayt'))} (${kb(m('eski', 'yerelBayt'))}) → ${kb(m('yeni', 'bayt'))} (${kb(m('yeni', 'yerelBayt'))}) | ${m('eski', 'dcl').toFixed(0)} → ${m('yeni', 'dcl').toFixed(0)} | ${m('eski', 'load').toFixed(0)} → ${m('yeni', 'load').toFixed(0)} | ${m('eski', 'lcp').toFixed(0)} → ${m('yeni', 'lcp').toFixed(0)} |`);
    console.log(L.at(-1));
  }
}
await browser.close();
L.push(`Toplam (16 ölçüm medyanı): istek eski ${toplam.eski.istek} → yeni ${toplam.yeni.istek}; ağırlık eski ${kb(toplam.eski.bayt)} → yeni ${kb(toplam.yeni.bayt)}`);

if (LH) {
  L.push('');
  L.push('## Lighthouse (yalnız performans kategorisi)');
  L.push('| Sayfa | Profil | Puan eski → yeni | FCP ms | LCP ms | TBT ms | CLS | Toplam bayt | İstek |');
  L.push('|---|---|---|---|---|---|---|---|---|');
  const chrome = chromium.executablePath();
  const tmp = join(tmpdir(), 'is012a-lh');
  mkdirSync(tmp, { recursive: true });
  const calistir = (url, profil) => {
    const cikti = join(tmp, `lh-${Date.now()}.json`);
    const argv = [LH, url, '--quiet', '--only-categories=performance', '--output=json', `--output-path=${cikti}`,
      `--chrome-path=${chrome}`, '--chrome-flags=--headless=new --no-first-run',
      '--blocked-url-patterns=*googletagmanager.com*', '--blocked-url-patterns=*google-analytics.com*', '--blocked-url-patterns=*open-meteo.com*'];
    if (profil === 'masaüstü') argv.push('--preset=desktop');
    execFileSync(process.execPath, argv, { stdio: 'ignore', timeout: 180000 });
    const j = JSON.parse(readFileSync(cikti, 'utf8'));
    const a = j.audits;
    return {
      puan: Math.round(j.categories.performance.score * 100),
      fcp: a['first-contentful-paint'].numericValue, lcp: a['largest-contentful-paint'].numericValue,
      tbt: a['total-blocking-time'].numericValue, cls: a['cumulative-layout-shift'].numericValue,
      bayt: a['total-byte-weight'].numericValue, istek: a['network-requests']?.details?.items?.length ?? 0,
    };
  };
  for (const yol of SAYFALAR) {
    for (const profil of ['masaüstü', 'mobil']) {
      const e = calistir(`${ESKI}/${yol}`, profil);
      const y = calistir(`${YENI}/${yol}`, profil);
      L.push(`| ${yol} | ${profil} | ${e.puan} → ${y.puan} | ${e.fcp.toFixed(0)} → ${y.fcp.toFixed(0)} | ${e.lcp.toFixed(0)} → ${y.lcp.toFixed(0)} | ${e.tbt.toFixed(0)} → ${y.tbt.toFixed(0)} | ${e.cls.toFixed(3)} → ${y.cls.toFixed(3)} | ${kb(e.bayt)} → ${kb(y.bayt)} | ${e.istek} → ${y.istek} |`);
      console.log(L.at(-1));
    }
  }
  L.push('Not: Lighthouse süreleri benzetimli (throttled) değerlerdir; aynı makinede ardışık koşulduğu için birkaç puanlık oynama gürültüdür.');
}
mkdirSync(join(KOK, 'kanit'), { recursive: true });
writeFileSync(join(KOK, 'kanit', '012a-performans.txt'), L.join('\n') + '\n', 'utf8');
console.log('-> kanit/012a-performans.txt');
