/**
 * <script> içine gömülen JSON için güvenli yazım (012-D2 takip, B-1).
 *
 * JSON.stringify "</script>" dizisini kaçırmaz; veriden gelen bir metin (ör. etkinlik özeti) <script> bloğunu
 * kapatıp betik çalıştırabilir. Burada <, > ve & ile U+2028/U+2029, JSON'un \uXXXX kaçışıyla yazılır: JSON olarak
 * anlam aynıdır (JSON.parse aynı değeri verir), HTML ayrıştırıcısı ise bloğun içinde etiket göremez.
 * Kullanıldığı yerler: SeoHead (JSON-LD, seo.ts jsonLd) ve Rezervasyon.astro (istemci verisi).
 * Bu dosya bilerek hiçbir şey içe aktarmaz (birim testine doğrudan girer).
 */

/** Karakterin JSON \uXXXX yazımı: "<" -> ters bölü + "u003c". */
const kacis = (c: string) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0');

/** Kaçırılacak karakterler: < > & ve U+2028/U+2029 (kaynakta satır sonu sayıldıkları için kodla kuruluyor). */
const TEHLIKELI = new RegExp('[<>&' + String.fromCharCode(0x2028, 0x2029) + ']', 'g');

/** JSON metnindeki tehlikeli karakterleri kaçırır (JSON.stringify çıktısına uygulanır). */
export function scriptIcinKacir(json: string): string {
  return json.replace(TEHLIKELI, kacis);
}

/** JSON.stringify + scriptIcinKacir. */
export function scriptJson(deger: unknown, bosluk?: number): string {
  return scriptIcinKacir(JSON.stringify(deger, null, bosluk));
}
