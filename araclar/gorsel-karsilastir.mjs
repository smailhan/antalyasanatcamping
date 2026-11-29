#!/usr/bin/env node
/**
 * Görsel karşılaştırma (Playwright): eski site ile yeni dist/ çıktısı, 8 sayfa x 1440 / 390 genişlik.
 *
 * Önce iki sunucu açık olmalı:
 *   eski:  node araclar/statik-sunucu.mjs ../camping-eski-html-site-2026-11-28 24322
 *   yeni:  pnpm build && pnpm preview            (http://127.0.0.1:24321)
 * Kullanım: node araclar/gorsel-karsilastir.mjs [--eski URL] [--yeni URL]
 *           [--onek 012a] [--sayfalar index,yilbasi,...] [--yeni-css 'css'] [--rapor 012a-gorsel.txt]
 *   012-C: --onek dosya adı öneki, --sayfalar yalnız bu sayfalar, --yeni-css yalnız yeni tarafa eklenen CSS
 *   (ör. yeni öğeyi gizleyip farkın yalnız ondan geldiğini göstermek için).
 *
 * Çıktı:
 *   kanit/012a-<sayfa>-<genişlik>-eski.png / -yeni.png / -fark.png  (tam sayfa)
 *   kanit/012a-gorsel.txt  piksel farkı oranı (pixelmatch), konsol hataları, yatay kayma
 *
 * Tutarlılık için (iki tarafa da aynen uygulanır):
 *  - Saat sabitlenir (page.clock.install): slayt geçişi, geri sayım ve yıl aynı anda donar.
 *  - Tüm CSS animasyon/geçişleri kapatılır; .reveal öğelerine "in" eklenir (kaydırınca görünme animasyonunun son hâli).
 *  - Sayfa bir kez sona kadar kaydırılır (lazy görseller yüklensin), başa dönülür, banner parallax değeri sıfırlanır.
 *  - Çerez bandı: localStorage 'cookie-consent' = 'denied' (bant çıkmaz, alt bilgide "Çerez Tercihleri" bağlantısı çıkar).
 *  - Dış servisler taklit edilir (istek gitmez, konsol hatası da üretmez): Google Analytics betiği boş döner,
 *    open-meteo sabit 18°C döner, Google Maps iframe'i boş sayfa döner. Fontlar ve Unsplash görselleri gerçek ağdan gelir.
 *  - Sayfalarda video yok (media/hero.mp4 hiçbir sayfada kullanılmıyor); olsaydı animasyon kapatma + saat dondurma ilk karede tutardı.
 */
import { chromium } from 'playwright';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const KOK = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const KANIT = join(KOK, 'kanit');
const arg = (ad, v) => { const i = process.argv.indexOf(ad); return i > -1 ? process.argv[i + 1] : v; };
const ESKI = arg('--eski', 'http://127.0.0.1:24322');
const YENI = arg('--yeni', 'http://127.0.0.1:24321');
const SABIT_ZAMAN = new Date('2026-11-28T12:00:00+03:00');
const ONEK = arg('--onek', '012a');
const SECILI = arg('--sayfalar', '');
const YENI_CSS = arg('--yeni-css', '');
const RAPOR = arg('--rapor', `${ONEK}-gorsel.txt`);

const TUM_SAYFALAR = [
  ['index', 'index.html'], ['adrasan', 'adrasan.html'], ['iletisim', 'iletisim.html'], ['yilbasi', 'yilbasi.html'],
  ['en-index', 'en/index.html'], ['en-adrasan', 'en/adrasan.html'], ['en-contact', 'en/contact.html'], ['en-new-year', 'en/new-year.html'],
];
const SAYFALAR = SECILI ? TUM_SAYFALAR.filter(([ad]) => SECILI.split(',').includes(ad)) : TUM_SAYFALAR;
const GENISLIKLER = [
  { w: 1440, h: 900, mobil: false },
  { w: 390, h: 844, mobil: true },
];

// html { scroll-behavior: smooth } kapatılır: yoksa başa dönüş animasyonlu olur ve sabit üst menü / parallax ara konumda çekilir.
const DONDUR_CSS = `html{scroll-behavior:auto!important}*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}`;

async function dissServisleriTaklitEt(context) {
  await context.route(/googletagmanager\.com|google-analytics\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  await context.route(/api\.open-meteo\.com/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"current":{"temperature_2m":18}}' }));
  await context.route(/maps\.google\.com\/maps/, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>harita</title>' }));
}

async function cek(browser, taban, yol, g, ekCss = '') {
  const context = await browser.newContext({
    viewport: { width: g.w, height: g.h }, deviceScaleFactor: 1, isMobile: g.mobil, hasTouch: g.mobil,
    locale: yol.startsWith('en/') ? 'en-US' : 'tr-TR', timezoneId: 'Europe/Istanbul', reducedMotion: 'no-preference',
  });
  await dissServisleriTaklitEt(context);
  await context.addInitScript(() => { try { localStorage.setItem('cookie-consent', 'denied'); } catch {} });
  const page = await context.newPage();
  await page.clock.install({ time: SABIT_ZAMAN });
  const konsol = [];
  page.on('console', (m) => { if (m.type() === 'error') konsol.push(`console.error: ${m.text()}`); });
  page.on('pageerror', (e) => konsol.push(`pageerror: ${e.message}`));
  page.on('requestfailed', (r) => konsol.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`));
  page.on('response', (r) => { if (r.status() >= 400) konsol.push(`HTTP ${r.status()}: ${r.url()}`); });

  await page.goto(`${taban}/${yol}`, { waitUntil: 'load' });
  await page.addStyleTag({ content: DONDUR_CSS + ekCss });
  await page.evaluate(() => document.querySelectorAll('.reveal').forEach((el) => el.classList.add('in')));
  // lazy görseller için sona kadar kaydır, sonra başa dön (sayfa saati sahte olduğundan bekleme Node tarafında)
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
    await Promise.all([...document.images].map((i) => (i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; }))));
  });
  // CSS arka plan görselleri (data-img -> --img) dahil her şeyin oturması için ağın durulmasını bekle
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(400);
  const scrollY = await page.evaluate(() => scrollY);
  if (scrollY !== 0) throw new Error(`${yol}: çekimden önce scrollY=${scrollY} (0 olmalı)`);

  const kayma = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    bodyScrollWidth: document.body.scrollWidth,
  }));
  const png = await page.screenshot({ fullPage: true, animations: 'disabled', caret: 'hide' });
  await context.close();
  return { png, konsol, kayma };
}

function karsilastir(aBuf, bBuf, farkYolu) {
  const a = PNG.sync.read(aBuf);
  const b = PNG.sync.read(bBuf);
  const w = Math.max(a.width, b.width);
  const h = Math.max(a.height, b.height);
  const genislet = (img) => {
    if (img.width === w && img.height === h) return img.data;
    const out = new PNG({ width: w, height: h });
    out.data.fill(0); // eksik alan saydam siyah: boyut farkı fark olarak sayılır
    PNG.bitblt(img, out, 0, 0, img.width, img.height, 0, 0);
    return out.data;
  };
  const fark = new PNG({ width: w, height: h });
  const n = pixelmatch(genislet(a), genislet(b), fark.data, w, h, { threshold: 0.1 });
  writeFileSync(farkYolu, PNG.sync.write(fark));
  return { n, toplam: w * h, oran: n / (w * h), eskiBoyut: `${a.width}x${a.height}`, yeniBoyut: `${b.width}x${b.height}` };
}

mkdirSync(KANIT, { recursive: true });
const browser = await chromium.launch();
const sonuc = [];
for (const [ad, yol] of SAYFALAR) {
  for (const g of GENISLIKLER) {
    const on = join(KANIT, `${ONEK}-${ad}-${g.w}`);
    const eski = await cek(browser, ESKI, yol, g);
    const yeni = await cek(browser, YENI, yol, g, YENI_CSS);
    writeFileSync(`${on}-eski.png`, eski.png);
    writeFileSync(`${on}-yeni.png`, yeni.png);
    const k = karsilastir(eski.png, yeni.png, `${on}-fark.png`);
    sonuc.push({ ad, yol, g, k, eski, yeni });
    console.log(`${ad.padEnd(12)} ${String(g.w).padStart(4)}  fark ${(k.oran * 100).toFixed(4)}%  (${k.n} px)  konsol eski/yeni ${eski.konsol.length}/${yeni.konsol.length}  kayma yeni ${yeni.kayma.scrollWidth - yeni.kayma.clientWidth}px`);
  }
}
await browser.close();

// ---------- rapor ----------
const L = [];
L.push(`İş ${ONEK.replace(/^0*(\d+)(\w)$/, '0$1-$2').toUpperCase()} — Görsel karşılaştırma (Playwright + pixelmatch, threshold 0.1)`);
if (YENI_CSS) L.push(`Yalnız yeni tarafa eklenen CSS: ${YENI_CSS}`);
L.push(`Tarih: ${new Date().toISOString()}   Chromium (Playwright)   sabit saat: ${SABIT_ZAMAN.toISOString()}`);
L.push(`Eski: ${ESKI}   Yeni: ${YENI}`);
L.push('Tam sayfa ekran görüntüsü; animasyon/geçiş kapalı, .reveal son hâlinde, dış servisler taklit (GA boş, open-meteo 18°C, harita iframe boş).');
L.push('Oran = farklı piksel / (en geniş x en yüksek). Boyutlar farklıysa eksik alan fark sayılır.');
L.push('');
L.push('| Sayfa | Genişlik | Eski boyut | Yeni boyut | Farklı piksel | Fark oranı |');
L.push('|---|---|---|---|---|---|');
for (const r of sonuc) L.push(`| ${r.yol} | ${r.g.w} | ${r.k.eskiBoyut} | ${r.k.yeniBoyut} | ${r.k.n} | ${(r.k.oran * 100).toFixed(4)} % |`);
L.push('');
L.push('## Yatay kayma (documentElement.scrollWidth - clientWidth; 0 = kayma yok)');
L.push('| Sayfa | Genişlik | Eski | Yeni |');
L.push('|---|---|---|---|');
for (const r of sonuc) L.push(`| ${r.yol} | ${r.g.w} | ${r.eski.kayma.scrollWidth - r.eski.kayma.clientWidth} px | ${r.yeni.kayma.scrollWidth - r.yeni.kayma.clientWidth} px |`);
L.push('');
L.push('## Konsol hataları (console.error, pageerror, başarısız istek, HTTP >= 400)');
let eskiT = 0, yeniT = 0;
for (const r of sonuc) {
  eskiT += r.eski.konsol.length; yeniT += r.yeni.konsol.length;
  if (r.eski.konsol.length || r.yeni.konsol.length) {
    L.push(`- ${r.yol} @${r.g.w}:`);
    for (const m of r.eski.konsol) L.push(`    eski: ${m}`);
    for (const m of r.yeni.konsol) L.push(`    yeni: ${m}`);
  }
}
L.push(`Toplam: eski ${eskiT}, yeni ${yeniT}`);
const enBuyuk = Math.max(...sonuc.map((r) => r.k.oran));
const kaymaVar = sonuc.filter((r) => r.g.w === 390 && r.yeni.kayma.scrollWidth > r.yeni.kayma.clientWidth);
L.push('');
L.push(`ÖZET: ${sonuc.length} görüntü çifti; en büyük fark oranı ${(enBuyuk * 100).toFixed(4)} %; yeni sitede konsol hatası ${yeniT}; 390'da yatay kayma olan sayfa ${kaymaVar.length}.`);
writeFileSync(join(KANIT, RAPOR), L.join('\n') + '\n', 'utf8');
console.log(L.at(-1));
