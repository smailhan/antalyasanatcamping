/**
 * Etkinlik sayfası için biçimlendirme: tarih, süre, fiyat, tatil/hafta sonu etiketi, başlık kırma.
 * Metin kalıpları bugünkü yilbasi.html ile birebir aynı çıkacak biçimde seçildi
 * (ör. "31 Aralık 2026 – 3 Ocak 2027", "3 gece 4 gün", "31 Aralık 2026, Perşembe").
 */
import type { Dil, Etkinlik, ProgramGunu } from './siteVerisi';

const AY = {
  tr: ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};
const AY_KISA = {
  tr: ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
};
const GUN = {
  tr: ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'],
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
};

/** "YYYY-AA-GG" -> UTC gece yarısı (saat dilimi kayması olmasın). */
function tarih(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

/** "31 Aralık 2026 – 3 Ocak 2027" / "10 – 17 Nisan 2027" / "28 Mart – 3 Nisan 2027" (EN aynı düzen). */
export function tarihAraligi(giris: string, cikis: string, dil: Dil): string {
  const a = tarih(giris), b = tarih(cikis);
  const ay = AY[dil];
  const [ag, aa, ay1] = [a.getUTCDate(), a.getUTCMonth(), a.getUTCFullYear()];
  const [bg, ba, by] = [b.getUTCDate(), b.getUTCMonth(), b.getUTCFullYear()];
  if (giris === cikis) return `${ag} ${ay[aa]} ${ay1}`;
  if (ay1 !== by) return `${ag} ${ay[aa]} ${ay1} – ${bg} ${ay[ba]} ${by}`;
  if (aa !== ba) return `${ag} ${ay[aa]} – ${bg} ${ay[ba]} ${by}`;
  return `${ag} – ${bg} ${ay[ba]} ${by}`;
}

/** "31 Aralık 2026, Perşembe" / "Thursday, 31 December 2026" */
export function uzunTarih(s: string, dil: Dil): string {
  const d = tarih(s);
  const g = `${d.getUTCDate()} ${AY[dil][d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  return dil === 'en' ? `${GUN.en[d.getUTCDay()]}, ${g}` : `${g}, ${GUN.tr[d.getUTCDay()]}`;
}

/** Ana sayfa kutucuğundaki tarih: { gun: "31", ay: "Aralık" } (EN "Dec"). */
export function kutucukTarihi(s: string, dil: Dil): { gun: string; ay: string } {
  const d = tarih(s);
  return { gun: String(d.getUTCDate()), ay: (dil === 'en' ? AY_KISA.en : AY.tr)[d.getUTCMonth()] };
}

/** "3 gece 4 gün" / "3 nights, 4 days" */
export function sure(geceSayisi: number, dil: Dil): string {
  const gun = geceSayisi + 1;
  if (dil === 'en') return `${geceSayisi} night${geceSayisi === 1 ? '' : 's'}, ${gun} day${gun === 1 ? '' : 's'}`;
  return `${geceSayisi} gece ${gun} gün`;
}

// Sabit tarihli resmî tatiller (AA-GG). Dinî bayramlar her yıl değiştiği için burada yok.
const RESMI_TATIL = ['01-01', '04-23', '05-01', '05-19', '07-15', '08-30', '10-29'];

/** Tarih aralığına göre "Resmî tatil ve hafta sonu" / "Resmî tatil" / "Hafta sonu" / null (Türkçe; çevirisi sözlükte). */
export function tatilEtiketi(giris: string, cikis: string): string | null {
  let tatil = false, haftaSonu = false;
  for (let d = tarih(giris); d <= tarih(cikis); d = new Date(d.getTime() + 864e5)) {
    const aaGg = d.toISOString().slice(5, 10);
    if (RESMI_TATIL.includes(aaGg)) tatil = true;
    if (d.getUTCDay() === 0 || d.getUTCDay() === 6) haftaSonu = true;
  }
  if (tatil && haftaSonu) return 'Resmî tatil ve hafta sonu';
  if (tatil) return 'Resmî tatil';
  if (haftaSonu) return 'Hafta sonu';
  return null;
}

/** Kişi başı fiyat: 600000 kuruş -> "6.000 ₺" (TR) / "₺6,000" (EN). Kuruş varsa iki hane gösterilir. */
export function fiyat(kurus: number, dil: Dil): string {
  const tl = kurus / 100;
  const hane = Number.isInteger(tl) ? 0 : 2;
  const s = new Intl.NumberFormat(dil === 'en' ? 'en-GB' : 'tr-TR', { minimumFractionDigits: hane, maximumFractionDigits: hane }).format(tl);
  return dil === 'en' ? `₺${s}` : `${s} ₺`;
}

const SAYI = {
  tr: ['', 'Bir', 'İki', 'Üç', 'Dört', 'Beş', 'Altı', 'Yedi', 'Sekiz', 'Dokuz', 'On'],
  en: ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'],
};
const kucuk = (s: string, dil: Dil) => s.toLocaleLowerCase(dil === 'tr' ? 'tr-TR' : 'en-GB');

/**
 * Giriş bloğundaki görselin başlığı: "Dört gün, dört farklı" + "deneyim" (iki satır).
 * Gün sayısı 2–10 değilse null (çağıran özet etiketi kullanır).
 */
export function gunDeneyimBasligi(gunSayisi: number, dil: Dil): [string, string] | null {
  if (gunSayisi < 2 || gunSayisi > 10) return null;
  const s = SAYI[dil][gunSayisi];
  return dil === 'en' ? [`${s} days, ${kucuk(s, dil)} different`, 'experiences'] : [`${s} gün, ${kucuk(s, dil)} farklı`, 'deneyim'];
}

/**
 * Büyük başlığı iki satıra böler (sitenin "Yılbaşı Özel<br>Programı", "Kamp Ateşi<br>Akşamları" düzeni):
 * 3+ sözcükte iki satırın uzunluğu en dengeli olan yerden kırar; 1–2 sözcük tek satır kalır.
 */
export function basligiBol(s: string): string[] {
  const w = s.trim().split(/\s+/);
  if (w.length < 3) return [w.join(' ')];
  let enIyi = 1, fark = Infinity;
  for (let i = 1; i < w.length; i++) {
    const f = Math.abs(w.slice(0, i).join(' ').length - w.slice(i).join(' ').length);
    if (f < fark) { fark = f; enIyi = i; }
  }
  return [w.slice(0, enIyi).join(' '), w.slice(enIyi).join(' ')];
}

/** "a\nb" -> ["a", "b"] (figcaption satırları); alt metin için satırlar boşlukla birleşir. */
export const satirlar = (s: string) => s.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);

/** Gün bloğunun görsel başlığı yoksa gün başlığı kullanılır. */
export const gorselBasligi = (g: ProgramGunu) => satirlar(g.gorselAlt || g.baslik);

/** Geri sayım hedefi: giriş günü 00:00, Türkiye saati (bugünkü sayfayla aynı). */
export const geriSayimHedefi = (e: Etkinlik) => `${e.giris}T00:00:00+03:00`;

/** Mutlak adres: "/media/x.webp" ya da "media/x.webp" -> https://alan/media/x.webp; http(s) aynen kalır. */
export function mutlak(u: string, base: string): string {
  try {
    return new URL(u.replace(/^\.\.\//, ''), base).href;
  } catch {
    return u;
  }
}

/** Metni kelime sınırında kısaltır (meta description için). */
export function kisalt(s: string, n = 160): string {
  const t = s.replace(/\s+/g, ' ').trim();
  if (t.length <= n) return t;
  const k = t.slice(0, n - 1);
  return k.slice(0, Math.max(k.lastIndexOf(' '), n - 30)).replace(/[\s,;:.–-]+$/, '') + '…';
}

/**
 * Giriş bloğu.
 * - 012-D: veride `girisBaslik` doluysa başlık odur ve açıklamanın bütün paragrafları metin olur; aşağıdaki
 *   ilk paragraf kuralı devreye girmez (PY kararı, 012-C devri b).
 * - `girisBaslik` boşsa (alanı taşımayan eski veri) eski kural: açıklamanın ilk paragrafı kısa bir başlık satırıysa
 *   (≤ 90 karakter, nokta/ünlem/soru ile bitmiyor ve ardından en az bir paragraf daha var) giriş başlığı (h2) olur;
 *   değilse başlık özetin ilk cümlesidir.
 */
export function girisBolumu(aciklama: string, ozet: string, girisBaslik = ''): { baslik: string; paragraflar: string[] } {
  const p = aciklama.split(/\r?\n\s*\r?\n/).map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const gb = girisBaslik.replace(/\s+/g, ' ').trim();
  if (gb) return { baslik: gb, paragraflar: p };
  if (p.length >= 2 && p[0].length <= 90 && !/[.!?…]$/.test(p[0])) return { baslik: p[0], paragraflar: p.slice(1) };
  const ilkCumle = (ozet.match(/^.*?[.!?](\s|$)/)?.[0] ?? ozet).trim().replace(/[.]$/, '');
  return { baslik: ilkCumle, paragraflar: p };
}
