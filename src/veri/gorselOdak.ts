/**
 * 012-C: sitede hazır duran görsellerin kadraj odağı (tile kutucuklarındaki --pos / --pos-m).
 * Odak etkinliğe değil görsele aittir; bugünkü yilbasi.html ve ana sayfadaki değerlerle aynı.
 * Veriden gelen (Storage) görsellerde kayıt yoksa ortalanır (CSS varsayılanı).
 */
const ODAK: Record<string, string> = {
  'yilbasi-kutlama.webp': '--pos:center 55%',
  'hero-aile.webp': '--pos:26% center; --pos-m:40% center',
  'hero-gece.webp': '--pos:40% center',
  'camlar-altinda-kahvalti.webp': '--pos:58% 60%',
  'orman-platformu.webp': '--pos:56% 55%',
  'kiralik-cadir.webp': '--pos:center 45%',
};

export function gorselOdak(u: string): string | undefined {
  const ad = u.split(/[?#]/)[0].split('/').pop() ?? '';
  return ODAK[ad];
}
