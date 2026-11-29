/**
 * 012-C veri katmanı birim testleri (node:test; ek bağımlılık yok).
 * Koşum: pnpm test   (node --experimental-strip-types --test "test/*.test.ts")
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import {
  ZAMAN_ASIMI_MS, veriyiGetir, veriyiCozumle, dildekiEtkinlikler, yilbasiEtkinligi,
  musaitlikEtiketi, genelMusaitlik, MUSAITLIK_ETIKETI, type Etkinlik,
} from '../src/veri/siteVerisi.ts';
import {
  tarihAraligi, uzunTarih, sure, fiyat, tatilEtiketi, basligiBol, girisBolumu, gunDeneyimBasligi, kisalt,
} from '../src/veri/etkinlikBicim.ts';

const ORNEK_YOL = new URL('../test-veri/siteVerisi.json', import.meta.url);
const ornek = () => JSON.parse(readFileSync(ORNEK_YOL, 'utf8'));
const json = (o: unknown, durum = 200) => new Response(JSON.stringify(o), { status: durum, headers: { 'content-type': 'application/json' } });
/** Abort sinyaline uyan, kendiliğinden hiç dönmeyen fetch. */
const askidaFetch: typeof fetch = (_u, init) => new Promise((_ok, red) => {
  init?.signal?.addEventListener('abort', () => red(Object.assign(new Error('aborted'), { name: 'AbortError' })));
});

// ---------- zaman aşımı ----------
test('zaman aşımı varsayılanı 5 sn', () => {
  assert.equal(ZAMAN_ASIMI_MS, 5000);
});

test('zaman aşımı: yanıt gelmezse boş veri döner, hata fırlatmaz', async () => {
  const t0 = Date.now();
  const v = await veriyiGetir({ url: 'http://ornek.invalid/siteVerisi', zamanAsimiMs: 80, fetchFn: askidaFetch });
  assert.equal(v._hata, 'zaman aşımı');
  assert.deepEqual(v.etkinlikler, []);
  assert.equal(v.surum, 1);
  assert.ok(Date.now() - t0 < 2000);
});

test('zaman aşımı: başlıklar gelip gövde akmazsa da boş veri döner', async () => {
  const akmayan = new ReadableStream({ start() { /* hiç veri gelmez, kapanmaz */ } });
  const fetchFn: typeof fetch = async () => new Response(akmayan, { status: 200 });
  const v = await veriyiGetir({ url: 'http://ornek.invalid/x', zamanAsimiMs: 80, fetchFn });
  assert.equal(v._hata, 'zaman aşımı');
  assert.deepEqual(v.etkinlikler, []);
});

// ---------- hata durumları ----------
test('bozuk JSON: boş veri', async () => {
  const v = await veriyiGetir({ url: 'http://x/', fetchFn: async () => new Response('{"surum":1, "etkinlikler": [', { status: 200 }) });
  assert.equal(v._hata, 'bozuk JSON');
  assert.deepEqual(v.etkinlikler, []);
});

test('HTTP hata kodu ve ağ hatası: boş veri', async () => {
  const a = await veriyiGetir({ url: 'http://x/', fetchFn: async () => json(ornek(), 500) });
  assert.equal(a._hata, 'HTTP 500');
  assert.deepEqual(a.etkinlikler, []);
  const b = await veriyiGetir({ url: 'http://x/', fetchFn: async () => { throw new TypeError('fetch failed'); } });
  assert.match(b._hata ?? '', /^ağ hatası/);
  assert.deepEqual(b.etkinlikler, []);
});

test('SITE_VERI_URL yoksa boş veri (istek atılmaz)', async () => {
  let cagrildi = false;
  const v = await veriyiGetir({ url: '', fetchFn: async () => { cagrildi = true; return json(ornek()); } });
  assert.equal(cagrildi, false);
  assert.deepEqual(v.etkinlikler, []);
});

// ---------- sürüm ----------
test('yanlış sürüm: boş veri', async () => {
  for (const surum of [2, 0, '1', null, undefined]) {
    const o = { ...ornek(), surum };
    const v = await veriyiGetir({ url: 'http://x/', fetchFn: async () => json(o) });
    assert.deepEqual(v.etkinlikler, [], `surum=${JSON.stringify(surum)}`);
    assert.match(v._hata ?? '', /sürüm/);
  }
});

test('doğru sürüm: örnek dosya iki etkinlikle okunur (http ve file://)', async () => {
  const a = await veriyiGetir({ url: 'http://x/', fetchFn: async () => json(ornek()) });
  assert.equal(a._hata, undefined);
  assert.deepEqual(a.etkinlikler.map((e) => e.slug), ['yilbasi-2026', 'sanat-haftasi-2027']);
  const b = await veriyiGetir({ url: pathToFileURL(ORNEK_YOL.pathname.replace(/^\/(\w:)/, '$1')).href });
  assert.equal(b.etkinlikler.length, 2);
});

// ---------- en: null ----------
test('en: null olan etkinlik İngilizce listeden çıkar, Türkçede kalır', () => {
  const v = veriyiCozumle(ornek());
  assert.deepEqual(dildekiEtkinlikler(v, 'tr').map((e) => e.slug), ['yilbasi-2026', 'sanat-haftasi-2027']);
  assert.deepEqual(dildekiEtkinlikler(v, 'en').map((e) => e.slug), ['yilbasi-2026']);
});

test('en yarım gelirse (özet boş) null sayılır', () => {
  const o = ornek();
  o.etkinlikler[0].en.ozet = '  ';
  const v = veriyiCozumle(o);
  assert.equal(v.etkinlikler[0].en, null);
  assert.deepEqual(dildekiEtkinlikler(v, 'en'), []);
  assert.equal(yilbasiEtkinligi(v, 'en'), null);
  assert.equal(yilbasiEtkinligi(v, 'tr')?.slug, 'yilbasi-2026');
});

test('geçersiz etkinlikler süzülür, sıra giriş tarihine göre', () => {
  const o = ornek();
  o.etkinlikler.reverse();
  o.etkinlikler.push({ slug: '../kotu', giris: '2027-01-01', cikis: '2027-01-02', tr: { ad: 'x' } });
  o.etkinlikler.push({ slug: 'tarihsiz', tr: { ad: 'x' } });
  const v = veriyiCozumle(o);
  assert.deepEqual(v.etkinlikler.map((e) => e.slug), ['yilbasi-2026', 'sanat-haftasi-2027']);
});

test('Yılbaşı seçimi: slug "yilbasi" ile başlayan en yakın etkinlik', () => {
  const o = ornek();
  const sonraki = structuredClone(o.etkinlikler[0]);
  Object.assign(sonraki, { slug: 'yilbasi-2027', giris: '2027-12-31', cikis: '2028-01-03' });
  o.etkinlikler.push(sonraki);
  const v = veriyiCozumle(o);
  assert.equal(yilbasiEtkinligi(v, 'tr')?.slug, 'yilbasi-2026');
});

// ---------- müsaitlik etiketi ----------
test('müsaitlik etiketi: musait / az / dolu', () => {
  assert.equal(musaitlikEtiketi('musait'), 'Yerler açık');
  assert.equal(musaitlikEtiketi('az'), 'Kontenjan sınırlı');
  assert.equal(musaitlikEtiketi('dolu'), 'Dolu');
});

test('müsaitlik etiketlerinin İngilizcesi sözlükte var', () => {
  const en = JSON.parse(readFileSync(new URL('../src/i18n/en.json', import.meta.url), 'utf8')).EN;
  const ek = JSON.parse(readFileSync(new URL('../src/i18n/en-ek.json', import.meta.url), 'utf8')).EN;
  const cevir = (s: string) => en[s] ?? ek[s];
  assert.equal(cevir(MUSAITLIK_ETIKETI.musait), 'Places available');
  assert.equal(cevir(MUSAITLIK_ETIKETI.az), 'Limited places');
  assert.equal(cevir(MUSAITLIK_ETIKETI.dolu), 'Fully booked');
});

test('genel müsaitlik: hepsi dolu -> dolu; az ya da kısmen dolu -> az; değilse musait', () => {
  const e = (m: Etkinlik['musaitlik']) => ({ ...veriyiCozumle(ornek()).etkinlikler[0], musaitlik: m });
  assert.equal(genelMusaitlik(e({ luks: 'dolu', normal: 'dolu', kendi: 'dolu' })), 'dolu');
  assert.equal(genelMusaitlik(e({ luks: 'az', normal: 'musait', kendi: 'musait' })), 'az');
  assert.equal(genelMusaitlik(e({ luks: 'dolu', normal: 'musait', kendi: 'musait' })), 'az');
  assert.equal(genelMusaitlik(e({ luks: 'musait', normal: 'musait', kendi: 'musait' })), 'musait');
  assert.equal(genelMusaitlik(e({})), 'musait');
});

test('geçersiz müsaitlik değeri yok sayılır', () => {
  const o = ornek();
  o.etkinlikler[0].musaitlik = { luks: 'belki', normal: 'dolu' };
  assert.deepEqual(veriyiCozumle(o).etkinlikler[0].musaitlik, { normal: 'dolu' });
});

// ---------- biçim (bugünkü yilbasi.html metinleriyle aynı) ----------
test('tarih ve süre metinleri bugünkü sayfayla aynı', () => {
  assert.equal(tarihAraligi('2026-12-31', '2027-01-03', 'tr'), '31 Aralık 2026 – 3 Ocak 2027');
  assert.equal(tarihAraligi('2026-12-31', '2027-01-03', 'en'), '31 December 2026 – 3 January 2027');
  assert.equal(tarihAraligi('2027-04-19', '2027-04-25', 'tr'), '19 – 25 Nisan 2027');
  assert.equal(uzunTarih('2026-12-31', 'tr'), '31 Aralık 2026, Perşembe');
  assert.equal(uzunTarih('2026-12-31', 'en'), 'Thursday, 31 December 2026');
  assert.equal(sure(3, 'tr'), '3 gece 4 gün');
  assert.equal(sure(3, 'en'), '3 nights, 4 days');
  assert.equal(tatilEtiketi('2026-12-31', '2027-01-03'), 'Resmî tatil ve hafta sonu');
  assert.equal(tatilEtiketi('2027-03-02', '2027-03-04'), null);
  assert.deepEqual(gunDeneyimBasligi(4, 'tr'), ['Dört gün, dört farklı', 'deneyim']);
  assert.deepEqual(gunDeneyimBasligi(4, 'en'), ['Four days, four different', 'experiences']);
});

test('başlık kırma: "Yılbaşı Özel / Programı", "New Year\'s / Special Program"', () => {
  assert.deepEqual(basligiBol('Yılbaşı Özel Programı'), ['Yılbaşı Özel', 'Programı']);
  assert.deepEqual(basligiBol("New Year's Special Program"), ["New Year's", 'Special Program']);
  assert.deepEqual(basligiBol('Sanat Haftası'), ['Sanat Haftası']);
});

test('giriş bloğu: kısa ilk paragraf başlık olur', () => {
  const g = girisBolumu('Yeni yıla doğanın kalbinde merhaba deyin\n\nÇam ormanının içinde dört gün.', 'Özet.');
  assert.equal(g.baslik, 'Yeni yıla doğanın kalbinde merhaba deyin');
  assert.deepEqual(g.paragraflar, ['Çam ormanının içinde dört gün.']);
  const h = girisBolumu('Tek paragraf.', 'İlk cümle burada. İkinci cümle.');
  assert.equal(h.baslik, 'İlk cümle burada');
});

test('kişi başı fiyat biçimi', () => {
  assert.equal(fiyat(950000, 'tr'), '9.500 ₺');
  assert.equal(fiyat(950000, 'en'), '₺9,500');
  assert.equal(fiyat(950050, 'tr'), '9.500,50 ₺');
  assert.ok(kisalt('a '.repeat(200)).length <= 160);
});
