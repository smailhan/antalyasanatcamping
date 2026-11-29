#!/usr/bin/env node
/**
 * 012-C: etkinlik sayfalarının ekran görüntüleri + konsol hatası ve yatay kayma denetimi (eski karşılığı yok).
 * Çekim koşulları gorsel-karsilastir.mjs ile aynı (saat sabit, animasyon kapalı, dış servisler taklit).
 *
 * Kullanım: node araclar/etkinlik-goruntu.mjs [--taban URL] [--onek 012c] [--yollar ad=yol,ad=yol] [--rapor dosya]
 */
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const KOK = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const KANIT = join(KOK, 'kanit');
const arg = (ad, v) => { const i = process.argv.indexOf(ad); return i > -1 ? process.argv[i + 1] : v; };
const TABAN = arg('--taban', 'http://127.0.0.1:24321');
const ONEK = arg('--onek', '012c');
const RAPOR = arg('--rapor', `${ONEK}-etkinlik-sayfalari.txt`);
const VARSAYILAN = [
  'detay-yilbasi-tr=yilbasi.html', 'detay-yilbasi-en=en/new-year.html',
  'detay-sanat-haftasi-tr=etkinlik/sanat-haftasi-2027',
  'liste-tr=etkinlikler', 'liste-en=en/events',
  'anasayfa-tr=index.html', 'yok-tr=etkinlik/olmayan-etkinlik',
].join(',');
const SAYFALAR = arg('--yollar', VARSAYILAN).split(',').map((s) => s.split('='));
const SABIT_ZAMAN = new Date('2026-11-28T12:00:00+03:00');
const GENISLIKLER = [{ w: 1440, h: 900, mobil: false }, { w: 390, h: 844, mobil: true }];
const DONDUR_CSS = 'html{scroll-behavior:auto!important}*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}';

async function cek(browser, yol, g) {
  const context = await browser.newContext({
    viewport: { width: g.w, height: g.h }, deviceScaleFactor: 1, isMobile: g.mobil, hasTouch: g.mobil,
    locale: yol.startsWith('en/') ? 'en-US' : 'tr-TR', timezoneId: 'Europe/Istanbul',
  });
  await context.route(/googletagmanager\.com|google-analytics\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  await context.route(/api\.open-meteo\.com/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"current":{"temperature_2m":18}}' }));
  await context.addInitScript(() => { try { localStorage.setItem('cookie-consent', 'denied'); } catch {} });
  const page = await context.newPage();
  await page.clock.install({ time: SABIT_ZAMAN });
  const konsol = [];
  page.on('console', (m) => { if (m.type() === 'error') konsol.push(`console.error: ${m.text()}`); });
  page.on('pageerror', (e) => konsol.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => konsol.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));
  page.on('response', (r) => { if (r.status() >= 400 && r.url() !== `${TABAN}/${yol}`) konsol.push(`HTTP ${r.status()}: ${r.url()}`); });
  const yanit = await page.goto(`${TABAN}/${yol}`, { waitUntil: 'load' });
  await page.addStyleTag({ content: DONDUR_CSS });
  await page.evaluate(() => document.querySelectorAll('.reveal').forEach((el) => el.classList.add('in')));
  const yukseklik = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < yukseklik; y += g.h - 100) {
    await page.evaluate((yy) => scrollTo({ top: yy, behavior: 'instant' }), y);
    await page.waitForTimeout(60);
  }
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.evaluate(async () => {
    scrollTo({ top: 0, behavior: 'instant' });
    document.querySelectorAll('.banner').forEach((b) => b.style.removeProperty('--parallax'));
    dispatchEvent(new Event('scroll'));
    await document.fonts.ready;
  });
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(400);
  const kayma = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const bilgi = await page.evaluate(() => ({
    title: document.title,
    hreflang: [...document.querySelectorAll('link[rel=alternate]')].map((l) => `${l.hreflang}=${l.href}`).join(' '),
    canonical: document.querySelector('link[rel=canonical]')?.href,
    robots: document.querySelector('meta[name=robots]')?.content || '',
    etiket: [...document.querySelectorAll('.teaser-meta .hot, .teaser-meta span:last-child')].map((x) => x.textContent).join(' | '),
    sayac: document.querySelector('#countdown [data-unit=d]')?.textContent || '',
    ld: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => {
      try { return JSON.parse(s.textContent)['@graph'].map((g) => g['@type']).join('+'); } catch (e) { return 'GEÇERSİZ'; }
    }).join(' '),
  }));
  const png = await page.screenshot({ fullPage: true, animations: 'disabled', caret: 'hide' });
  await context.close();
  return { png, konsol, kayma, durum: yanit?.status(), bilgi };
}

mkdirSync(KANIT, { recursive: true });
const browser = await chromium.launch();
const L = [`İş 012-C — Etkinlik sayfaları: ekran görüntüsü, konsol, yatay kayma (${new Date().toISOString()})`, `Taban: ${TABAN}   sabit saat: ${SABIT_ZAMAN.toISOString()}`, ''];
L.push('| Görüntü | Adres | Genişlik | HTTP | Konsol hatası | Yatay kayma |', '|---|---|---|---|---|---|');
const ayrinti = [];
let hata = 0, kaymaT = 0;
for (const [ad, yol] of SAYFALAR) {
  for (const g of GENISLIKLER) {
    const r = await cek(browser, yol, g);
    const dosya = `${ONEK}-${ad}-${g.w}.png`;
    writeFileSync(join(KANIT, dosya), r.png);
    hata += r.konsol.length; if (r.kayma > 0) kaymaT++;
    L.push(`| kanit/${dosya} | /${yol} | ${g.w} | ${r.durum} | ${r.konsol.length} | ${r.kayma} px |`);
    for (const k of r.konsol) ayrinti.push(`  ${yol} @${g.w}: ${k}`);
    if (g.w === 1440) ayrinti.push(`  /${yol}: title="${r.bilgi.title}" canonical=${r.bilgi.canonical} hreflang[${r.bilgi.hreflang}] robots="${r.bilgi.robots}" JSON-LD=${r.bilgi.ld} etiket="${r.bilgi.etiket}" geri sayım=${r.bilgi.sayac}`);
    console.log(`${ad} ${g.w} HTTP ${r.durum} konsol ${r.konsol.length} kayma ${r.kayma}`);
  }
}
await browser.close();
L.push('', '## Ayrıntı', ...ayrinti, '', `ÖZET: ${SAYFALAR.length * 2} görüntü; konsol hatası ${hata}; 390/1440'ta yatay kayma olan görüntü ${kaymaT}.`);
writeFileSync(join(KANIT, RAPOR), L.join('\n') + '\n', 'utf8');
console.log(L.at(-1));
