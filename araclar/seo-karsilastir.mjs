#!/usr/bin/env node
/**
 * SEO ve metin karşılaştırması: eski sabit HTML site ile dist/ çıktısı.
 *
 * Kullanım:  node araclar/seo-karsilastir.mjs [--eski <klasör>] [--yeni <klasör>] [--cikti <dosya>]
 * Varsayılan: eski = ../camping-eski-html-site-2026-11-28, yeni = dist, çıktı = kanit/012a-seo.txt
 *
 * Her sayfa için alan alan karşılaştırır:
 *  - head: html lang, title, meta description, canonical, hreflang (tr/en/x-default), og:*, twitter:*,
 *    JSON-LD (@graph öğesi başına), ayrıca charset/viewport/theme-color/icon/preload/stylesheet,
 *    head içindeki script'ler (src + satır içi içerik: analitik aynı mı)
 *  - gövde: görünür metin (etiketler ayıklanır, boşluk normalleştirilir), öznitelik metinleri
 *    (alt, aria-label, placeholder, title), bağlantılar (a[href] sırasıyla), görsel kaynakları
 *    (img src, data-img, iframe src), body içindeki script'ler, form alanları (id/type/option)
 *  - site: sitemap.xml ve robots.txt bayt bayt
 * HTML spec uyumlu ayrıştırıcıyla (parse5) okunur; böylece yalnız yazım biçimi farkları
 * (ör. <path/> ile <path></path>, ' ile &#39;) fark sayılmaz, anlam farkları sayılır.
 * Fark varsa çıkış kodu 1.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'parse5';

const KOK = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (ad, varsayilan) => {
  const i = process.argv.indexOf(ad);
  return i > -1 ? process.argv[i + 1] : varsayilan;
};
const ESKI = resolve(KOK, arg('--eski', '../camping-eski-html-site-2026-11-28'));
const YENI = resolve(KOK, arg('--yeni', 'dist'));
const CIKTI = resolve(KOK, arg('--cikti', 'kanit/012a-seo.txt'));

const SAYFALAR = [
  'index.html', 'adrasan.html', 'iletisim.html', 'yilbasi.html',
  'en/index.html', 'en/adrasan.html', 'en/contact.html', 'en/new-year.html',
];

// ---------- DOM yardımcıları ----------
const attr = (el, ad) => el.attrs?.find((a) => a.name === ad)?.value;
function* gez(dugum) {
  yield dugum;
  for (const c of dugum.childNodes || []) yield* gez(c);
  if (dugum.content) yield* gez(dugum.content); // <template>
}
const bul = (kok, f) => [...gez(kok)].filter((d) => d.tagName && f(d));
const ilk = (kok, ad) => bul(kok, (d) => d.tagName === ad)[0];
const bosluk = (s) => (s || '').replace(/\s+/g, ' ').trim();
function metin(dugum) {
  let s = '';
  for (const d of gez(dugum)) if (d.nodeName === '#text') s += d.value;
  return s;
}
/** Görünür gövde metni: script/style/noscript/template dışındaki metin düğümleri. */
function gorunurMetin(dugum) {
  const GIZLI = new Set(['script', 'style', 'noscript', 'template']);
  const parcalar = [];
  (function yuru(d) {
    if (d.tagName && GIZLI.has(d.tagName)) return;
    if (d.nodeName === '#text') parcalar.push(d.value);
    for (const c of d.childNodes || []) yuru(c);
  })(dugum);
  return bosluk(parcalar.join(' '));
}

// ---------- alan çıkarımı ----------
function alanlar(html) {
  const doc = parse(html);
  const htmlEl = ilk(doc, 'html');
  const head = ilk(doc, 'head');
  const body = ilk(doc, 'body');
  const A = new Map();
  const ekle = (k, v) => A.set(k, v === undefined ? '(yok)' : v);

  ekle('head: html[lang]', attr(htmlEl, 'lang'));
  ekle('head: <title>', bosluk(metin(ilk(head, 'title'))));
  const metalar = bul(head, (d) => d.tagName === 'meta');
  const linkler = bul(head, (d) => d.tagName === 'link');
  const metaAd = (ad) => metalar.filter((m) => attr(m, 'name') === ad).map((m) => attr(m, 'content')).join(' | ') || undefined;
  ekle('head: meta charset', metalar.map((m) => attr(m, 'charset')).filter(Boolean).join('') || undefined);
  ekle('head: meta description', metaAd('description'));
  ekle('head: meta viewport', metaAd('viewport'));
  ekle('head: meta theme-color', metaAd('theme-color'));
  ekle('head: meta robots', metaAd('robots'));
  const rel = (r) => linkler.filter((l) => (attr(l, 'rel') || '').split(/\s+/).includes(r));
  ekle('head: link canonical', rel('canonical').map((l) => attr(l, 'href')).join(' | ') || undefined);
  for (const l of rel('alternate')) ekle(`head: hreflang ${attr(l, 'hreflang')}`, attr(l, 'href'));
  // og:* ve twitter:* (aynı özellik birden çok kez geçerse sırasıyla birleştirilir)
  const og = new Map();
  for (const m of metalar) {
    const k = attr(m, 'property') || attr(m, 'name') || '';
    if (/^(og|twitter|article|fb):/.test(k)) og.set(k, (og.has(k) ? og.get(k) + ' | ' : '') + attr(m, 'content'));
  }
  for (const [k, v] of og) ekle(`head: ${k}`, v);
  ekle('head: link icon', rel('icon').map((l) => `${attr(l, 'type') || ''} ${attr(l, 'href')}`.trim()).join(' | ') || undefined);
  ekle('head: link apple-touch-icon', rel('apple-touch-icon').map((l) => attr(l, 'href')).join(' | ') || undefined);
  ekle('head: link preload', rel('preload').map((l) => `${attr(l, 'as')} ${attr(l, 'href')} ${attr(l, 'fetchpriority') || ''}`.trim()).join(' | ') || undefined);
  ekle('head: link preconnect', rel('preconnect').map((l) => attr(l, 'href')).join(' | ') || undefined);
  ekle('head: link stylesheet', rel('stylesheet').map((l) => attr(l, 'href')).join(' | ') || undefined);

  // JSON-LD: @graph öğesi başına ayrı alan
  const ldler = bul(head, (d) => d.tagName === 'script' && attr(d, 'type') === 'application/ld+json');
  ekle('head: JSON-LD blok sayısı', String(ldler.length));
  ldler.forEach((s, i) => {
    let j;
    try { j = JSON.parse(metin(s)); } catch (e) { ekle(`head: JSON-LD[${i}]`, `GEÇERSİZ JSON: ${e.message}`); return; }
    ekle(`head: JSON-LD[${i}] @context`, j['@context']);
    const graf = Array.isArray(j['@graph']) ? j['@graph'] : [j];
    graf.forEach((g, k) => ekle(`head: JSON-LD[${i}] @graph[${k}] ${g['@type']}`, JSON.stringify(g)));
  });
  // head içindeki diğer script'ler (analitik)
  const headJs = bul(head, (d) => d.tagName === 'script' && attr(d, 'type') !== 'application/ld+json');
  ekle('head: script listesi', headJs.map((s) => {
    const src = attr(s, 'src');
    const bayrak = ['async', 'defer'].filter((b) => attr(s, b) !== undefined).join(',');
    return src ? `src=${src}${bayrak ? ` [${bayrak}]` : ''}` : `satır içi: ${bosluk(metin(s))}`;
  }).join('\n      '));

  // ---------- gövde ----------
  ekle('gövde: görünür metin', gorunurMetin(body));
  const OZ = ['alt', 'aria-label', 'placeholder', 'title'];
  ekle('gövde: öznitelik metinleri (alt/aria-label/placeholder/title)',
    bul(body, (d) => OZ.some((o) => attr(d, o) !== undefined))
      .flatMap((d) => OZ.filter((o) => attr(d, o) !== undefined).map((o) => `${d.tagName}[${o}]=${attr(d, o)}`)).join('\n      '));
  ekle('gövde: bağlantılar (a[href])',
    bul(body, (d) => d.tagName === 'a').map((a) => {
      const ek = ['target', 'rel', 'hreflang', 'lang'].filter((o) => attr(a, o)).map((o) => `${o}=${attr(a, o)}`).join(' ');
      return `${attr(a, 'href')}${ek ? ` (${ek})` : ''}`;
    }).join('\n      '));
  ekle('gövde: görseller (img src, data-img, iframe src, style)',
    bul(body, (d) => attr(d, 'src') || attr(d, 'data-img') || /url\(/.test(attr(d, 'style') || ''))
      .map((d) => `${d.tagName} ${attr(d, 'src') || ''}${attr(d, 'data-img') ? ` data-img=${attr(d, 'data-img')}` : ''}${/url\(/.test(attr(d, 'style') || '') ? ` style=${attr(d, 'style')}` : ''}`.trim()).join('\n      '));
  ekle('gövde: script listesi', bul(body, (d) => d.tagName === 'script').map((s) => attr(s, 'src') || `satır içi: ${bosluk(metin(s))}`).join(' | ') || '(yok)');
  ekle('gövde: form alanları',
    bul(body, (d) => ['form', 'input', 'select', 'textarea', 'button', 'option'].includes(d.tagName))
      .map((d) => `${d.tagName}${attr(d, 'id') ? '#' + attr(d, 'id') : ''}${attr(d, 'type') ? `[${attr(d, 'type')}]` : ''}${d.tagName === 'option' ? ` "${bosluk(metin(d))}"` : ''}${attr(d, 'required') !== undefined ? ' required' : ''}`)
      .join(' '));
  ekle('gövde: id listesi', bul(body, (d) => attr(d, 'id')).map((d) => attr(d, 'id')).join(' '));
  ekle('gövde: class listesi (yerleşim)', bul(body, (d) => attr(d, 'class')).map((d) => `${d.tagName}.${bosluk(attr(d, 'class')).replace(/ /g, '.')}`).join(' '));
  return A;
}

function ilkFark(a, b) {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const bas = Math.max(0, i - 60);
  return `konum ${i}: eski «…${a.slice(bas, i + 80)}…»\n      yeni «…${b.slice(bas, i + 80)}…»`;
}

// ---------- çalıştır ----------
const satirlar = [];
const yaz = (s = '') => satirlar.push(s);
let toplamAlan = 0;
let toplamFark = 0;
const farkListesi = [];

yaz(`İş ${arg('--is', '012-A')} — SEO ve metin karşılaştırması`);
yaz(`Tarih: ${new Date().toISOString()}`);
yaz(`Eski: ${ESKI}`);
yaz(`Yeni: ${YENI}`);
yaz('Yöntem: parse5 ile ayrıştırma; metinlerde boşluk normalleştirilir (\\s+ -> tek boşluk). Yalnız yazım biçimi (<path/>, &#39;, satır kırılımı) fark sayılmaz.');
yaz('='.repeat(100));

for (const s of SAYFALAR) {
  const ep = join(ESKI, s);
  const yp = join(YENI, s);
  yaz();
  yaz(`## ${s}`);
  if (!existsSync(ep) || !existsSync(yp)) {
    toplamFark++;
    farkListesi.push(`${s}: dosya yok (eski: ${existsSync(ep)}, yeni: ${existsSync(yp)})`);
    yaz(`  FARK  dosya eksik — eski var mı: ${existsSync(ep)}, yeni var mı: ${existsSync(yp)}`);
    continue;
  }
  const E = alanlar(readFileSync(ep, 'utf8'));
  const Y = alanlar(readFileSync(yp, 'utf8'));
  const anahtarlar = [...new Set([...E.keys(), ...Y.keys()])];
  let sayfaFark = 0;
  for (const k of anahtarlar) {
    toplamAlan++;
    const e = E.has(k) ? E.get(k) : '(alan yok)';
    const y = Y.has(k) ? Y.get(k) : '(alan yok)';
    const kisa = (v) => (v.length > 140 ? `${v.slice(0, 140)}… (${v.length} karakter)` : v);
    if (e === y) {
      yaz(`  AYNI  ${k}: ${kisa(e.split('\n')[0])}`);
    } else {
      sayfaFark++;
      toplamFark++;
      farkListesi.push(`${s} — ${k}`);
      yaz(`  FARK  ${k}`);
      yaz(`      ${ilkFark(e, y)}`);
    }
  }
  yaz(`  -> ${anahtarlar.length} alan, ${sayfaFark} fark`);
}

yaz();
yaz('## Site dosyaları (bayt bayt)');
for (const f of ['sitemap.xml', 'robots.txt']) {
  toplamAlan++;
  const e = existsSync(join(ESKI, f)) ? readFileSync(join(ESKI, f)) : null;
  const y = existsSync(join(YENI, f)) ? readFileSync(join(YENI, f)) : null;
  const ayni = e && y && Buffer.compare(e, y) === 0;
  if (!ayni) { toplamFark++; farkListesi.push(f); }
  yaz(`  ${ayni ? 'AYNI' : 'FARK'}  ${f} (${e?.length ?? 'yok'} / ${y?.length ?? 'yok'} bayt)`);
}

yaz();
yaz('='.repeat(100));
yaz(`ÖZET: ${SAYFALAR.length} sayfa, ${toplamAlan} alan karşılaştırıldı, ${toplamFark} fark.`);
for (const f of farkListesi) yaz(`  - ${f}`);

mkdirSync(dirname(CIKTI), { recursive: true });
writeFileSync(CIKTI, satirlar.join('\n') + '\n', 'utf8');
console.log(`ÖZET: ${SAYFALAR.length} sayfa, ${toplamAlan} alan, ${toplamFark} fark -> ${CIKTI}`);
process.exit(toplamFark ? 1 : 0);
