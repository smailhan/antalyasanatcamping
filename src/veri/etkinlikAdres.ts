/**
 * 012-C: etkinlik adresleri (hepsi dil köküne göreli: TR "/", EN "/en/").
 * - Yılbaşı etkinliği (slug'ı "yilbasi" ile başlayan en yakın etkinlik) eski adreste kalır: yilbasi.html / new-year.html.
 * - Diğerleri: etkinlik/<slug> / event/<slug>.
 * - Menüdeki "Etkinlikler": 2+ etkinlik -> liste; tek etkinlik -> onun sayfası; hiç yoksa yilbasi.html (bugünkü gibi).
 */
import { adres, listeAdresi, detayAdresi, type Dil } from '../i18n/ceviri';
import { dildekiEtkinlikler, yilbasiEtkinligi, type Etkinlik, type SiteVerisi } from './siteVerisi';

export function etkinlikAdresi(veri: SiteVerisi, e: Etkinlik, dil: Dil): string {
  return yilbasiEtkinligi(veri, dil)?.slug === e.slug ? adres(dil, 'yilbasi.html') : detayAdresi(dil, e.slug);
}

/** Dil köküne göre site içi yol (canonical/sitemap için): "yilbasi.html", "en/event/x" ... */
export function etkinlikYolu(veri: SiteVerisi, e: Etkinlik, dil: Dil): string {
  return (dil === 'en' ? 'en/' : '') + etkinlikAdresi(veri, e, dil);
}

export function menuEtkinlikAdresi(veri: SiteVerisi, dil: Dil): string {
  const liste = dildekiEtkinlikler(veri, dil);
  if (liste.length >= 2) return listeAdresi(dil);
  if (liste.length === 1) return etkinlikAdresi(veri, liste[0], dil);
  return adres(dil, 'yilbasi.html');
}

/** Sayfa yolundaki "Etkinlikler" halkası: 2+ etkinlik -> liste; değilse anasayfadaki #etkinlikler (bugünkü gibi). */
export function kirintiEtkinlikAdresi(veri: SiteVerisi, dil: Dil): string {
  return dildekiEtkinlikler(veri, dil).length >= 2 ? listeAdresi(dil) : adres(dil, 'index.html', '#etkinlikler');
}

/** "/media/x.webp" gibi kök adresleri sayfaya göreli yapar (kok: sayfadan site köküne önek, ör. "../"). */
export function sayfayaGoreli(u: string, kok: string): string {
  return u.startsWith('/') && !u.startsWith('//') ? kok + u.slice(1) : u;
}
