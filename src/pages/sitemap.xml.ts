/**
 * 012-C: sitemap.xml derleme anında üretilir. Bugünkü giriş satırları (src/veri/sitemap-sabit.xml) bayt bayt
 * aynen kalır; veride etkinlik varsa liste ve detay sayfaları </urlset>'ten hemen önce, sona eklenir.
 * Yılbaşı etkinliği zaten /yilbasi.html ve /en/new-year.html girişleriyle listede olduğu için tekrar eklenmez.
 * 012-D2: rezervasyon (/rezervasyon.html, /en/booking.html) ve KVKK (/kvkk.html, /en/privacy.html) girişleri her
 * durumda bugünkü satırlardan sonra eklenir. Veri yoksa çıktı = bugünkü dosya (bayt bayt) + bu 4 giriş.
 */
import type { APIRoute } from 'astro';
import sabit from '../veri/sitemap-sabit.xml?raw';
import { BASE } from '../veri/seo';
import { siteVerisi, yilbasiEtkinligi } from '../veri/siteVerisi';
import { etkinlikYolu } from '../veri/etkinlikAdres';

export const prerender = true;

const SON = '</urlset>';
/** 012-D2: yeni sayfaların lastmod'u (sayfaların eklendiği gün; veriden bağımsız, derlemeden derlemeye sabit). */
const YENI_SAYFA_LASTMOD = '2026-11-29';

function giris(loc: string, lastmod: string, priority: string, alt: { tr: string; en: string | null }, eol: string): string {
  const s = [
    '  <url>',
    `    <loc>${BASE}${loc}</loc>`,
    `    <lastmod>${lastmod}</lastmod>`,
    `    <priority>${priority}</priority>`,
    `    <xhtml:link rel="alternate" hreflang="tr" href="${BASE}${alt.tr}"/>`,
    ...(alt.en !== null ? [`    <xhtml:link rel="alternate" hreflang="en" href="${BASE}${alt.en}"/>`] : []),
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${BASE}${alt.tr}"/>`,
    '  </url>',
  ];
  return s.join(eol) + eol;
}

export const GET: APIRoute = async () => {
  const veri = await siteVerisi();
  const i = sabit.lastIndexOf(SON);
  const yilbasiSlug = yilbasiEtkinligi(veri, 'tr')?.slug;
  const etkinlikler = veri.etkinlikler.filter((e) => e.slug !== yilbasiSlug);
  if (i < 0) return yanit(sabit);
  // Satır sonu, dosyanın son satırlarıyla aynı olsun (bugünkü dosyada CRLF).
  const eol = sabit.slice(0, i).endsWith('\r\n') ? '\r\n' : '\n';
  const lastmod = (veri.uretim || new Date().toISOString()).slice(0, 10);
  let ek = '';
  // 012-D2: rezervasyon ve KVKK sayfaları her durumda (veriden bağımsız), bugünkü satırlardan hemen sonra.
  const rez = { tr: 'rezervasyon.html', en: 'en/booking.html' };
  const kvkk = { tr: 'kvkk.html', en: 'en/privacy.html' };
  ek += giris(rez.tr, YENI_SAYFA_LASTMOD, '0.8', rez, eol);
  ek += giris(rez.en, YENI_SAYFA_LASTMOD, '0.8', rez, eol);
  ek += giris(kvkk.tr, YENI_SAYFA_LASTMOD, '0.3', kvkk, eol);
  ek += giris(kvkk.en, YENI_SAYFA_LASTMOD, '0.3', kvkk, eol);
  if (veri.etkinlikler.length === 0) return yanit(sabit.slice(0, i) + ek + sabit.slice(i));
  ek += giris('etkinlikler', lastmod, '0.8', { tr: 'etkinlikler', en: 'en/events' }, eol);
  ek += giris('en/events', lastmod, '0.8', { tr: 'etkinlikler', en: 'en/events' }, eol);
  for (const e of etkinlikler) {
    const alt = { tr: etkinlikYolu(veri, e, 'tr'), en: e.en ? etkinlikYolu(veri, e, 'en') : null };
    ek += giris(alt.tr, lastmod, '0.8', alt, eol);
    if (alt.en) ek += giris(alt.en, lastmod, '0.8', alt, eol);
  }
  return yanit(sabit.slice(0, i) + ek + sabit.slice(i));
};

const yanit = (s: string) => new Response(s, { headers: { 'content-type': 'application/xml; charset=utf-8' } });
