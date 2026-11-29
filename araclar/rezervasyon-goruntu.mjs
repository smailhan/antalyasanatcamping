#!/usr/bin/env node
/**
 * 012-D2: rezervasyon sayfası ekran görüntüleri (kanit/012d-*), 1440 ve 390 genişlikte. Her görüntüde konsol hataları
 * ve yatay kayma ölçülür; özet kanit/012d-goruntuler.txt (ya da --rapor) dosyasına yazılır.
 *
 * Önce sahte sunucu (24323) ve vercel-yerel (24321) açık olmalı (bkz. test-akis/rezervasyon.test.mjs).
 * Kullanım: node araclar/rezervasyon-goruntu.mjs [--takim ana|yakinda] [--rapor 012d-goruntuler.txt]
 *   ana     : adım 1, adım 2, adım 3, hata (yerYok, ağ hatası), EN adım 1 ve sonuç, KVKK, veri yok (rezervasyon kapalı değil)
 *   yakinda : /yilbasi.html ve /en/new-year.html — sunucu SITE_VERI_URL=...siteVerisi?yilbasiYok=1 ile açılmış olmalı
 */
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const KOK = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (ad, v) => { const i = process.argv.indexOf(ad); return i > -1 ? process.argv[i + 1] : v; };
const SITE = arg('--site', 'http://127.0.0.1:24321');
const SAHTE = arg('--sahte', 'http://127.0.0.1:24323');
const TAKIM = arg('--takim', 'ana');
const RAPOR = arg('--rapor', TAKIM === 'ana' ? '012d-goruntuler.txt' : `012d-goruntuler-${TAKIM}.txt`);
const DONDUR = `html{scroll-behavior:auto!important}*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}`;

const fiyatHazir = (p) => p.waitForFunction(() => /\d/.test(document.getElementById('rezToplam')?.textContent || ''));
async function doldur(p, en = false) {
  await p.fill('#rezAd', en ? 'John Smith' : 'Elif Yılmaz');
  await p.fill('#rezTelefon', en ? '+44 20 7946 0958' : '0532 123 45 67');
  await p.fill('#rezEposta', en ? 'john@example.com' : 'elif@ornek.com');
  await p.check('#rezKvkk');
}
const gonder = (p) => p.locator('#rezGonder').click();
const senaryo = (p, ad) => p.route(`${SAHTE}/siteRezervasyon`, (r) => r.continue({ url: `${SAHTE}/siteRezervasyon?senaryo=${ad}` }));

const TAKIMLAR = {
  ana: [
    ['adim1', '/rezervasyon.html?paket=ornek-yilbasi-2026', async (p) => { await p.getByRole('button', { name: 'Çocuk (0–12 yaş, ücretsiz): artır' }).click(); await fiyatHazir(p); }],
    ['adim2', '/rezervasyon.html?paket=ornek-yilbasi-2026', async (p) => { await fiyatHazir(p); await doldur(p); await p.fill('#rezNot', 'Akşam 20:00 gibi varırız.'); }],
    ['adim3', '/rezervasyon.html?paket=ornek-yilbasi-2026', async (p) => { await fiyatHazir(p); await doldur(p); await gonder(p); await p.locator('#rezSonuc').waitFor({ state: 'visible' }); }],
    ['hata-yeryok', '/rezervasyon.html?paket=ornek-yilbasi-2026', async (p) => { await senaryo(p, 'yerYok'); await fiyatHazir(p); await doldur(p); await gonder(p); await p.waitForFunction(() => document.getElementById('rezMesaj').textContent); }, /409/],
    ['hata-ag', '/rezervasyon.html?paket=ornek-yilbasi-2026', async (p) => { await senaryo(p, 'ag'); await fiyatHazir(p); await doldur(p); await gonder(p); await p.waitForFunction(() => document.getElementById('rezMesaj').textContent); }, /Failed to load resource|ERR_/],
    ['hata-kapasite', '/rezervasyon.html?giris=2027-03-01&cikis=2027-03-03&yetiskin=4&cocuk=1', async (p) => { await p.waitForFunction(() => document.getElementById('rezKapasite').classList.contains('uyari')); }],
    ['sinir', '/rezervasyon.html?tur=konaklama&giris=2027-02-01&cikis=2027-02-21&yetiskin=2&cadir=3', async (p) => { await p.waitForFunction(() => document.getElementById('rezFiyatDurum').classList.contains('uyari')); }],
    ['konaklama', '/rezervasyon.html?tur=konaklama&giris=2027-02-14&cikis=2027-02-17&yetiskin=2&cocuk=1', async (p) => { await fiyatHazir(p); }],
    ['en-adim1', '/en/booking.html?paket=ornek-yilbasi-2026', async (p) => { await fiyatHazir(p); }],
    ['en-adim3', '/en/booking.html?paket=ornek-yilbasi-2026', async (p) => { await fiyatHazir(p); await doldur(p, true); await gonder(p); await p.locator('#rezSonuc').waitFor({ state: 'visible' }); }],
    ['kvkk', '/kvkk.html', async () => {}],
    ['en-privacy', '/en/privacy.html', async () => {}],
  ],
  yakinda: [
    ['yilbasi-yakinda', '/yilbasi.html', async () => {}],
    ['en-new-year-yakinda', '/en/new-year.html', async () => {}],
  ],
};

const satirlar = [];
const tarayici = await chromium.launch();
let sorun = 0;
for (const [ad, yol, eylem, beklenen] of TAKIMLAR[TAKIM]) {
  for (const w of [1440, 390]) {
    await fetch(`${SAHTE}/_sifirla`, { method: 'POST' }).catch(() => {});
    const ctx = await tarayici.newContext({ viewport: { width: w, height: w === 390 ? 844 : 900 }, isMobile: w === 390, hasTouch: w === 390, deviceScaleFactor: 1, locale: w === 390 ? 'tr-TR' : 'tr-TR', timezoneId: 'Europe/Istanbul' });
    await ctx.addInitScript(() => { try { localStorage.setItem('cookie-consent', 'denied'); } catch {} });
    await ctx.route(/googletagmanager\.com|google-analytics\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
    await ctx.route(/api\.open-meteo\.com/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"current":{"temperature_2m":18}}' }));
    const p = await ctx.newPage();
    const hatalar = [];
    p.on('console', (m) => { if (m.type() === 'error') hatalar.push(m.text()); });
    p.on('pageerror', (e) => hatalar.push('pageerror: ' + e.message));
    await p.goto(SITE + yol, { waitUntil: 'networkidle' });
    await p.addStyleTag({ content: DONDUR });
    await p.evaluate(() => document.querySelectorAll('.reveal').forEach((e) => e.classList.add('in')));
    await eylem(p);
    await p.waitForTimeout(300);
    await p.evaluate(() => window.scrollTo(0, 0));
    await p.waitForTimeout(200);
    const kayma = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const dosya = `012d-${ad}-${w}.png`;
    await p.screenshot({ path: join(KOK, 'kanit', dosya), fullPage: true });
    const beklenmeyen = hatalar.filter((h) => !(beklenen && beklenen.test(h)));
    if (kayma !== 0 || beklenmeyen.length) sorun++;
    satirlar.push(`| ${dosya} | ${yol} | ${kayma} px | ${beklenmeyen.length ? beklenmeyen.join(' / ') : 'yok'} | ${hatalar.length - beklenmeyen.length ? `${hatalar.length - beklenmeyen.length} (bilerek: ${beklenen})` : '-'} |`);
    console.log(satirlar.at(-1));
    await ctx.close();
  }
}
await tarayici.close();
const rapor = [
  `İş 012-D2 — rezervasyon ekran görüntüleri (takım: ${TAKIM})`,
  `Tarih: ${new Date().toISOString()}   Site: ${SITE}   Sahte sunucu: ${SAHTE}`,
  'Tam sayfa; animasyonlar kapalı; çerez bandı kapalı (denied); dış servisler taklit.',
  '',
  '| Görüntü | Adres | Yatay kayma | Beklenmeyen konsol hatası | Bilerek oluşan |',
  '|---|---|---|---|---|',
  ...satirlar,
  '',
  sorun ? `SORUN: ${sorun} görüntüde kayma ya da beklenmeyen konsol hatası var.` : 'Sonuç: kayma 0, beklenmeyen konsol hatası 0.',
].join('\n') + '\n';
writeFileSync(join(KOK, 'kanit', RAPOR), rapor);
process.exit(sorun ? 1 : 0);
