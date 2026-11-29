/**
 * İki dil desteği. Çeviriler eski sitenin sözlüğünden (tools/translations_en.py) gelir:
 * `python araclar/ceviri-aktar.py` ile src/i18n/en.json'a aktarılır, burada yeniden yazılmaz.
 *
 * - t(dil, metin): ortak bileşenlerde tek tek metin çevirisi.
 * - govdeyiCevir(html): sayfa gövdeleri için eski tools/build_en.py'nin birebir JS karşılığı
 *   (translate_text_nodes + rewrite_paths + SPECIAL). Böylece İngilizce gövde, Türkçe gövde
 *   ve sözlükten eski üreticiyle aynı biçimde türetilir.
 */
import veri from './en.json';
import ek from './en-ek.json';

export type Dil = 'tr' | 'en';
export type TrSayfa = 'index.html' | 'yilbasi.html' | 'adrasan.html' | 'iletisim.html';

const EN: Record<string, string> = veri.EN;
const SPECIAL: [string, string][] = veri.SPECIAL as [string, string][];
/** Türkçe dosya -> /en/ altındaki İngilizce dosya */
export const EN_SAYFA: Record<TrSayfa, string> = veri.PAGES as Record<TrSayfa, string>;

/** 012-C ek sözlüğü (yeni arayüz metinleri). Yalnız t() kullanır; govdeyiCevir'e karışmaz. */
const EK: Record<string, string> = ek.EN;

const has = (k: string) => Object.prototype.hasOwnProperty.call(EN, k);
const hasEk = (k: string) => Object.prototype.hasOwnProperty.call(EK, k);

/** Ortak bileşenler için: Türkçe metnin İngilizcesi (sözlükte yoksa metnin kendisi). */
export function t(dil: Dil, tr: string): string {
  if (dil !== 'en') return tr;
  return has(tr) ? EN[tr] : hasEk(tr) ? EK[tr] : tr;
}

/** Sayfa içi bağlantı: Türkçe dosya adı -> o dildeki dosya adı (aynı klasöre göreli). */
export function adres(dil: Dil, tr: TrSayfa, hash = ''): string {
  return (dil === 'en' ? EN_SAYFA[tr] : tr) + hash;
}

/** css/, js/, media/ için göreli önek: /en/ sayfaları bir üst klasöre çıkar. */
export const onek = (dil: Dil) => (dil === 'en' ? '../' : '');

// --- 012-C: etkinlik adresleri (dil köküne göreli: TR kök "/", EN kök "/en/") ---
/** Etkinlik listesi: /etkinlikler, /en/events */
export const listeAdresi = (dil: Dil) => (dil === 'en' ? 'events' : 'etkinlikler');
/** Etkinlik detayı: /etkinlik/<slug>, /en/event/<slug> */
export const detayAdresi = (dil: Dil, slug: string) => (dil === 'en' ? `event/${slug}` : `etkinlik/${slug}`);

// --- 012-D2: rezervasyon ve KVKK sayfaları (dil köküne göreli) ---
/** Rezervasyon sayfası: /rezervasyon.html, /en/booking.html (PY kararı: menü ve alt bilgi buraya gider). */
export const rezervasyonAdresi = (dil: Dil) => (dil === 'en' ? 'booking.html' : 'rezervasyon.html');
/** Aydınlatma metni: /kvkk.html, /en/privacy.html (alt bilgideki "Gizlilik Politikası"). */
export const gizlilikAdresi = (dil: Dil) => (dil === 'en' ? 'privacy.html' : 'kvkk.html');

// --- build_en.py karşılığı -------------------------------------------------

/** Python html.escape(s, quote) karşılığı */
function kacis(s: string, quote: boolean): string {
  s = s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  if (quote) s = s.replace(/"/g, '&quot;').replace(/'/g, '&#x27;');
  return s;
}
const reKacis = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// en uzun anahtar önce: kısa sözcükler uzun cümleleri bozmasın (Python sorted(..., key=len, reverse=True) ile aynı, kararlı sıralama)
const ANAHTARLAR = Object.keys(EN).sort((a, b) => b.length - a.length);

function metinDugumleriniCevir(s: string): string {
  for (const tr of ANAHTARLAR) {
    const en = EN[tr];
    for (const v of new Set([tr, kacis(tr, false)])) {
      const re = new RegExp('(>\\s*)' + reKacis(v) + '(\\s*<)', 'g');
      s = s.replace(re, (_m, a: string, b: string) => a + kacis(en, false) + b);
      for (const attr of ['alt', 'aria-label', 'placeholder', 'title']) {
        s = s.split(`${attr}="${v}"`).join(`${attr}="${kacis(en, true)}"`);
      }
    }
  }
  return s;
}

function yollariDuzelt(s: string): string {
  s = s.replace(/((?:href|src|data-img)=")(css\/|js\/|media\/)/g, '$1../$2');
  for (const [tr, en] of Object.entries(EN_SAYFA)) {
    const re = new RegExp('href="' + reKacis(tr) + '(#[^"]*)?"', 'g');
    s = s.replace(re, (_m, h?: string) => `href="${en}${h || ''}"`);
  }
  return s;
}

/** Türkçe gövde HTML'ini İngilizceye çevirir (dil 'tr' ise dokunmaz). */
export function govdeyiCevir(dil: Dil, html: string): string {
  if (dil !== 'en') return html;
  for (const [a, b] of SPECIAL) html = html.split(a).join(b);
  return yollariDuzelt(metinDugumleriniCevir(html));
}
