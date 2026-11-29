/**
 * 012-C veri katmanı: uygulamanın herkese açık `siteVerisi` uç noktası (İş 012, "Veri sözleşmesi").
 *
 * - Adres `SITE_VERI_URL` ortam değişkeninden okunur (http(s):// ya da yerel deneme için file://).
 * - Zaman aşımı 5 sn. Ağ hatası, zaman aşımı, bozuk JSON, beklenmeyen biçim ya da `surum !== 1`
 *   durumunda BOŞ veri döner; sayfa asla çökmez. Nedeni yalnız tanı için `_hata` alanındadır.
 * - Bu dosya Astro'ya bağlı değildir (birim testleri node:test ile doğrudan koşar).
 */

// ---------- sözleşme türleri ----------
export type Musaitlik = 'musait' | 'az' | 'dolu';
export type Dil = 'tr' | 'en';

export interface Tip {
  id: string;
  ad: { tr: string; en: string };
  enCokKisi: number;
}

export interface ProgramGunu {
  baslik: string;
  altBaslik: string;
  maddeler: string[];
  gorsel: string;
  /** Görselin alt yazısı. Sitede görselin üstünde başlık (figcaption) olarak da gösterilir; "\n" satır kırar. */
  gorselAlt: string;
}

export interface EtkinlikMetni {
  ad: string;
  ustEtiket: string;
  /** Giriş bloğunun başlığı (h2). Boşsa açıklamanın ilk kısa paragrafı ya da özetin ilk cümlesi kullanılır. */
  girisBaslik: string;
  ozet: string;
  /** Paragraflar boş satırla ("\n\n") ayrılır. */
  aciklama: string;
  program: ProgramGunu[];
}

export interface Fiyat {
  tipId: string;
  kisiBasiKurus: number;
}

export interface Etkinlik {
  id: string;
  slug: string;
  /** YYYY-AA-GG */
  giris: string;
  /** YYYY-AA-GG */
  cikis: string;
  geceSayisi: number;
  tr: EtkinlikMetni;
  /** İngilizce ad ve özet dolu değilse null: etkinlik İngilizce sitede görünmez. */
  en: EtkinlikMetni | null;
  kapak: string;
  gorseller: string[];
  fiyatlar: Fiyat[];
  musaitlik: Record<string, Musaitlik>;
}

export interface Konaklama {
  tipId: string;
  ilkGece: string;
  sonGece: string;
  kisiBasiGecelikKurus: number;
  musaitlik: Musaitlik;
}

export interface SiteVerisi {
  surum: 1;
  uretim: string;
  tipler: Tip[];
  etkinlikler: Etkinlik[];
  konaklama: Konaklama[];
  iletisim: { whatsapp: string };
  /** Sözleşmede yok: veri alınamadıysa nedeni (yalnız tanı/günlük için). */
  _hata?: string;
}

export const ZAMAN_ASIMI_MS = 5000;

export function bosVeri(hata?: string): SiteVerisi {
  const v: SiteVerisi = { surum: 1, uretim: '', tipler: [], etkinlikler: [], konaklama: [], iletisim: { whatsapp: '' } };
  if (hata) v._hata = hata;
  return v;
}

// ---------- doğrulama ----------
const MUSAITLIKLER: Musaitlik[] = ['musait', 'az', 'dolu'];
const TARIH = /^\d{4}-\d{2}-\d{2}$/;
/** Slug adreste kullanılır: yalnız küçük harf, rakam ve tire. */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const dizeMi = (x: unknown): x is string => typeof x === 'string';
const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const dize = (x: unknown) => (dizeMi(x) ? x : '');
const dizeler = (x: unknown) => (Array.isArray(x) ? x.filter(dizeMi) : []);
const musaitlikMi = (x: unknown): x is Musaitlik => MUSAITLIKLER.includes(x as Musaitlik);

function metniAl(x: unknown): EtkinlikMetni | null {
  if (!nesneMi(x) || !dize(x.ad).trim()) return null;
  const program = (Array.isArray(x.program) ? x.program : []).filter(nesneMi).map((g) => ({
    baslik: dize(g.baslik),
    altBaslik: dize(g.altBaslik),
    maddeler: dizeler(g.maddeler),
    gorsel: dize(g.gorsel),
    gorselAlt: dize(g.gorselAlt),
  }));
  return { ad: dize(x.ad), ustEtiket: dize(x.ustEtiket), girisBaslik: dize(x.girisBaslik), ozet: dize(x.ozet), aciklama: dize(x.aciklama), program };
}

function etkinligiAl(x: unknown): Etkinlik | null {
  if (!nesneMi(x)) return null;
  const slug = dize(x.slug);
  const giris = dize(x.giris);
  const cikis = dize(x.cikis);
  const tr = metniAl(x.tr);
  if (!SLUG.test(slug) || !TARIH.test(giris) || !TARIH.test(cikis) || !tr) return null;
  // Sözleşme: `en` yalnız İngilizce ad ve özet doluysa gelir; yarım gelirse yok sayılır.
  const enHam = metniAl(x.en);
  const en = enHam && enHam.ozet.trim() ? enHam : null;
  const musaitlik: Record<string, Musaitlik> = {};
  if (nesneMi(x.musaitlik)) for (const [k, v] of Object.entries(x.musaitlik)) if (musaitlikMi(v)) musaitlik[k] = v;
  const fiyatlar = (Array.isArray(x.fiyatlar) ? x.fiyatlar : [])
    .filter(nesneMi)
    .filter((f) => dizeMi(f.tipId) && Number.isFinite(f.kisiBasiKurus) && (f.kisiBasiKurus as number) >= 0)
    .map((f) => ({ tipId: f.tipId as string, kisiBasiKurus: Math.round(f.kisiBasiKurus as number) }));
  const gece = Number(x.geceSayisi);
  return {
    id: dize(x.id),
    slug,
    giris,
    cikis,
    geceSayisi: Number.isInteger(gece) && gece >= 0 ? gece : geceFarki(giris, cikis),
    tr,
    en,
    kapak: dize(x.kapak),
    gorseller: dizeler(x.gorseller),
    fiyatlar,
    musaitlik,
  };
}

function geceFarki(giris: string, cikis: string): number {
  return Math.max(0, Math.round((Date.parse(cikis) - Date.parse(giris)) / 864e5));
}

/** Ham JSON'u sözleşmeye göre süzer. Yanlış sürüm ya da beklenmeyen kök biçim: boş veri. */
export function veriyiCozumle(ham: unknown): SiteVerisi {
  if (!nesneMi(ham)) return bosVeri('kök nesne değil');
  if (ham.surum !== 1) return bosVeri(`desteklenmeyen sürüm: ${JSON.stringify(ham.surum)}`);
  const tipler: Tip[] = (Array.isArray(ham.tipler) ? ham.tipler : []).filter(nesneMi).filter((t) => dizeMi(t.id)).map((t) => {
    const ad = nesneMi(t.ad) ? t.ad : {};
    return { id: t.id as string, ad: { tr: dize(ad.tr) || (t.id as string), en: dize(ad.en) || dize(ad.tr) || (t.id as string) }, enCokKisi: Number(t.enCokKisi) || 0 };
  });
  const etkinlikler = (Array.isArray(ham.etkinlikler) ? ham.etkinlikler : [])
    .map(etkinligiAl)
    .filter((e): e is Etkinlik => e !== null)
    .sort((a, b) => a.giris.localeCompare(b.giris));
  const konaklama: Konaklama[] = (Array.isArray(ham.konaklama) ? ham.konaklama : []).filter(nesneMi)
    .filter((k) => dizeMi(k.tipId) && musaitlikMi(k.musaitlik))
    .map((k) => ({ tipId: k.tipId as string, ilkGece: dize(k.ilkGece), sonGece: dize(k.sonGece), kisiBasiGecelikKurus: Number(k.kisiBasiGecelikKurus) || 0, musaitlik: k.musaitlik as Musaitlik }));
  const iletisim = nesneMi(ham.iletisim) ? { whatsapp: dize(ham.iletisim.whatsapp) } : { whatsapp: '' };
  return { surum: 1, uretim: dize(ham.uretim), tipler, etkinlikler, konaklama, iletisim };
}

// ---------- getirme ----------
export interface GetirSecenek {
  /** Varsayılan: process.env.SITE_VERI_URL */
  url?: string;
  zamanAsimiMs?: number;
  /** Testler için değiştirilebilir. */
  fetchFn?: typeof fetch;
}

function ortamAdresi(): string {
  try {
    return (typeof process !== 'undefined' && process.env?.SITE_VERI_URL) || '';
  } catch {
    return '';
  }
}

/** Veriyi getirir. Hiçbir durumda hata fırlatmaz; sorun olursa boş veri döner. */
export async function veriyiGetir(s: GetirSecenek = {}): Promise<SiteVerisi> {
  const url = s.url ?? ortamAdresi();
  if (!url) return bosVeri('SITE_VERI_URL tanımlı değil');
  const sure = s.zamanAsimiMs ?? ZAMAN_ASIMI_MS;
  try {
    let metin: string;
    if (url.startsWith('file:')) {
      const { readFile } = await import('node:fs/promises');
      metin = await readFile(new URL(url), 'utf8');
    } else {
      const ctrl = new AbortController();
      const zamanlayici = setTimeout(() => ctrl.abort(), sure);
      try {
        const yanit = await (s.fetchFn ?? fetch)(url, { signal: ctrl.signal, headers: { accept: 'application/json' } });
        if (!yanit.ok) return bosVeri(`HTTP ${yanit.status}`);
        // Gövde okunurken de süre işler (yavaş akan yanıt).
        metin = await Promise.race([
          yanit.text(),
          new Promise<never>((_, red) => ctrl.signal.addEventListener('abort', () => red(new Error('zaman aşımı')), { once: true })),
        ]);
      } finally {
        clearTimeout(zamanlayici);
      }
    }
    let ham: unknown;
    try {
      ham = JSON.parse(metin);
    } catch {
      return bosVeri('bozuk JSON');
    }
    return veriyiCozumle(ham);
  } catch (e) {
    const ad = (e as Error)?.name;
    return bosVeri(ad === 'AbortError' || (e as Error)?.message === 'zaman aşımı' ? 'zaman aşımı' : `ağ hatası: ${(e as Error)?.message}`);
  }
}

// Aynı süreçte kısa önbellek: derlemede sayfalar tek istek paylaşır; sunucuda sıcak işlev 60 sn yeniden kullanır.
const ONBELLEK_MS = 60_000;
let onbellek: { url: string; zaman: number; soz: Promise<SiteVerisi> } | null = null;

/** Sayfaların kullandığı giriş noktası (önbellekli). */
export function siteVerisi(): Promise<SiteVerisi> {
  const url = ortamAdresi();
  const simdi = Date.now();
  if (onbellek && onbellek.url === url && simdi - onbellek.zaman < ONBELLEK_MS) return onbellek.soz;
  const soz = veriyiGetir({ url }).then((v) => {
    if (v._hata && v._hata !== 'SITE_VERI_URL tanımlı değil') console.warn(`[siteVerisi] veri alınamadı (${v._hata}); sabit içerik gösteriliyor.`);
    return v;
  });
  // Başarısız sonuç önbellekte tutulmaz (bir sonraki istek yeniden dener).
  onbellek = { url, zaman: simdi, soz };
  soz.then((v) => { if (v._hata && onbellek?.soz === soz) onbellek = null; });
  return soz;
}

// ---------- seçim ve etiket yardımcıları ----------

/** O dilde gösterilecek etkinlikler: İngilizcede `en: null` olanlar çıkar. Sıra giriş tarihine göre. */
export function dildekiEtkinlikler(veri: SiteVerisi, dil: Dil): Etkinlik[] {
  return veri.etkinlikler.filter((e) => dil === 'tr' || e.en !== null);
}

export function etkinlikMetni(e: Etkinlik, dil: Dil): EtkinlikMetni {
  return dil === 'en' && e.en ? e.en : e.tr;
}

/** /yilbasi.html ve /en/new-year.html'in gösterdiği etkinlik: slug'ı "yilbasi" ile başlayan en yakın etkinlik. */
export function yilbasiEtkinligi(veri: SiteVerisi, dil: Dil): Etkinlik | null {
  return dildekiEtkinlikler(veri, dil).find((e) => e.slug.startsWith('yilbasi')) ?? null;
}

/**
 * 012-D (012-C'den devredilen a): /yilbasi.html ne göstersin?
 * - 'etkinlik': veride Yılbaşı etkinliği var -> etkinlik detayı.
 * - 'yakinda' : veri alındı ama Yılbaşı etkinliği yok -> "Yeni yılbaşı programı yakında açıklanacak" (eski programa düşmez).
 * - 'sabit'   : veri alınamadı -> bugünkü sabit içerik (geri düşüş yalnız bu durumda).
 */
/** Bugünkü sabit Yılbaşı programının son günü (yayına alma, 29.11.2026). Bu tarihe kadar uygulamada hiç etkinlik yoksa sabit program gösterilir. */
export const SABIT_YILBASI_SON_GUN = '2027-01-03';

/** İstanbul saatine göre bugün (YYYY-MM-DD). */
export function istanbulBugun(simdi: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(simdi);
}

/**
 * Yılbaşı sayfasının hâli:
 * - 'etkinlik': uygulamada (dilinde) Yılbaşı etkinliği var.
 * - 'sabit': veri alınamadı; ya da uygulamada henüz HİÇ etkinlik yok ve sabit programın tarihi geçmedi
 *   (yayına alma düzeltmesi: uygulama ayarlanmadan sayfa boş "yakında"ya düşmesin).
 * - 'yakinda': veri var ama Yılbaşı etkinliği yok (başka etkinlikler var ya da sabit programın tarihi geçti).
 */
export function yilbasiDurumu(veri: SiteVerisi, dil: Dil, bugun: string = istanbulBugun()): 'etkinlik' | 'yakinda' | 'sabit' {
  if (yilbasiEtkinligi(veri, dil)) return 'etkinlik';
  if (veri._hata) return 'sabit';
  if (veri.etkinlikler.length === 0 && bugun <= SABIT_YILBASI_SON_GUN) return 'sabit';
  return 'yakinda';
}

/** Müsaitlik etiketi (Türkçe; İngilizcesi src/i18n/en-ek.json sözlüğünde). */
export const MUSAITLIK_ETIKETI: Record<Musaitlik, string> = {
  musait: 'Yerler açık',
  az: 'Kontenjan sınırlı',
  dolu: 'Dolu',
};

export function musaitlikEtiketi(m: Musaitlik): string {
  return MUSAITLIK_ETIKETI[m] ?? MUSAITLIK_ETIKETI.musait;
}

/**
 * Etkinliğin genel müsaitliği (sayfadaki tek etiket): fiyatı olan tiplerin hepsi dolu ise "dolu";
 * herhangi biri "az" ya da "dolu" ise "az"; değilse "musait". Bilgi yoksa "musait".
 */
export function genelMusaitlik(e: Etkinlik): Musaitlik {
  const tipler = e.fiyatlar.length ? e.fiyatlar.map((f) => f.tipId) : Object.keys(e.musaitlik);
  const d = tipler.map((t) => e.musaitlik[t] ?? 'musait');
  if (!d.length) return 'musait';
  if (d.every((x) => x === 'dolu')) return 'dolu';
  if (d.some((x) => x === 'az' || x === 'dolu')) return 'az';
  return 'musait';
}
