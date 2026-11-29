/**
 * 012-C: etkinlik sayfalarının SEO verisi (title, description, canonical, hreflang, og:*, JSON-LD)
 * siteVerisi'nden üretilir. Biçim sabit sayfalarınkiyle aynıdır (SeoHead + jsonLd).
 */
import { t, type Dil } from '../i18n/ceviri';
import { ADDRESS, BASE, SITE, crumbs, type SayfaSeo } from './seo';
import { dildekiEtkinlikler, etkinlikMetni, yilbasiEtkinligi, type Etkinlik, type Musaitlik, type SiteVerisi } from './siteVerisi';
import { etkinlikYolu } from './etkinlikAdres';
import { kisalt, mutlak, tarihAraligi } from './etkinlikBicim';

const KUYRUK = ' | Adrasan – Karaöz | Ay Işığım Camping';
const UYGUNLUK: Record<Musaitlik, string> = {
  musait: 'https://schema.org/InStock',
  az: 'https://schema.org/LimitedAvailability',
  dolu: 'https://schema.org/SoldOut',
};

/** Ad yıl içermiyorsa yıl eklenir: "Yılbaşı Özel Programı 2026–2027". */
function baslik(e: Etkinlik, ad: string): string {
  if (/\b\d{4}\b/.test(ad)) return ad;
  const [y1, y2] = [e.giris.slice(0, 4), e.cikis.slice(0, 4)];
  return `${ad} ${y1 === y2 ? y1 : `${y1}–${y2}`}`;
}

const anaYol = (dil: Dil) => (dil === 'en' ? 'en/' : '');

/** Event JSON-LD nesnesi (detay sayfası ve liste sayfası ortak). */
export function eventLd(veri: SiteVerisi, e: Etkinlik, dil: Dil): object {
  const m = etkinlikMetni(e, dil);
  const url = BASE + etkinlikYolu(veri, e, dil);
  const gorseller = [e.kapak, ...e.gorseller].filter(Boolean).map((u) => mutlak(u, BASE));
  const tipAdi = (id: string) => veri.tipler.find((x) => x.id === id)?.ad[dil] ?? id;
  return {
    '@type': 'Event',
    name: baslik(e, m.ad),
    description: m.ozet,
    startDate: e.giris,
    endDate: e.cikis,
    eventStatus: 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    ...(gorseller.length ? { image: [...new Set(gorseller)] } : {}),
    location: { '@type': 'Place', name: SITE, address: ADDRESS },
    organizer: { '@type': 'Organization', name: SITE, url: BASE + anaYol(dil) },
    url,
    ...(e.fiyatlar.length
      ? {
          offers: e.fiyatlar.map((f) => ({
            '@type': 'Offer',
            name: tipAdi(f.tipId),
            price: (f.kisiBasiKurus / 100).toFixed(2),
            priceCurrency: 'TRY',
            availability: UYGUNLUK[e.musaitlik[f.tipId] ?? 'musait'],
            url,
          })),
        }
      : {}),
  };
}

/** Detay sayfası (/etkinlik/<slug>, /en/event/<slug>, ya da Yılbaşı için /yilbasi.html, /en/new-year.html). */
export function detaySeo(veri: SiteVerisi, e: Etkinlik, dil: Dil): SayfaSeo {
  const m = etkinlikMetni(e, dil);
  const yolTr = etkinlikYolu(veri, e, 'tr');
  const yolEn = e.en ? etkinlikYolu(veri, e, 'en') : null;
  const yol = dil === 'en' ? (yolEn as string) : yolTr;
  const listeYolu = dil === 'en' ? 'en/events' : 'etkinlikler';
  const yilbasi = yilbasiEtkinligi(veri, dil)?.slug === e.slug;
  return {
    lang: dil,
    alt: { tr: yolTr, en: yolEn },
    path: yol,
    title: baslik(e, m.ad) + KUYRUK,
    desc: kisalt(`${tarihAraligi(e.giris, e.cikis, dil)}: ${m.ozet}`),
    // /yilbasi.html'in paylaşım görseli (1200x630) siteye ait olduğu için korunur; diğer etkinliklerde kapak.
    image: yilbasi || !e.kapak ? 'media/og-yilbasi.jpg' : mutlak(e.kapak, BASE),
    imageBoyut: yilbasi || !e.kapak,
    preload: e.kapak || 'media/hero-kamp.webp',
    ld: [
      eventLd(veri, e, dil),
      crumbs([[t(dil, 'Anasayfa'), anaYol(dil)], [t(dil, 'Etkinlikler'), listeYolu], [m.ad, yol]]),
    ],
  };
}

/** Liste sayfası (/etkinlikler, /en/events). */
export function listeSeo(veri: SiteVerisi, dil: Dil, onYukle: string): SayfaSeo {
  const yol = dil === 'en' ? 'en/events' : 'etkinlikler';
  const etkinlikler = dildekiEtkinlikler(veri, dil);
  const desc = dil === 'en'
    ? 'Events at Ay Işığım Camping in Adrasan – Karaöz, Antalya: the New Year art camp, workshops and special weeks. Dates, program and prices per person.'
    : "Ay Işığım Camping etkinlikleri: Adrasan – Karaöz'de yılbaşı sanat kampı, atölyeler ve özel haftalar. Tarihler, program ve kişi başı fiyatlar.";
  return {
    lang: dil,
    alt: { tr: 'etkinlikler', en: 'en/events' },
    path: yol,
    title: (dil === 'en' ? 'Events' : 'Etkinlikler') + KUYRUK,
    desc,
    image: 'media/og-yilbasi.jpg',
    preload: onYukle,
    ld: [
      ...(etkinlikler.length
        ? [{
            '@type': 'ItemList',
            name: t(dil, 'Etkinlikler'),
            itemListElement: etkinlikler.map((e, i) => ({ '@type': 'ListItem', position: i + 1, item: eventLd(veri, e, dil) })),
          }]
        : []),
      crumbs([[t(dil, 'Anasayfa'), anaYol(dil)], [t(dil, 'Etkinlikler'), yol]]),
    ],
  };
}

/**
 * 012-D (012-C devri a): veri var ama Yılbaşı etkinliği yok. /yilbasi.html adresi korunur ve indekslenir; eski
 * programın tarihli Event JSON-LD'si YAZILMAZ (bayat bilgi olmasın), yalnız sayfa yolu.
 */
export function yilbasiYakindaSeo(dil: Dil): SayfaSeo {
  const yol = dil === 'en' ? 'en/new-year.html' : 'yilbasi.html';
  return {
    lang: dil,
    alt: { tr: 'yilbasi.html', en: 'en/new-year.html' },
    path: yol,
    title: dil === 'en'
      ? 'New Year Camp in Adrasan – Karaöz, Antalya | Ay Işığım Camping'
      : 'Yılbaşı Kamp Programı | Adrasan – Karaöz | Ay Işığım Camping',
    desc: dil === 'en'
      ? 'Our next New Year art camp in Adrasan – Karaöz will be announced soon. Contact Ay Işığım Camping for details.'
      : "Adrasan – Karaöz'deki yeni yılbaşı sanat kampımızın programı yakında açıklanacak. Bilgi için Ay Işığım Camping ile iletişime geçin.",
    image: 'media/og-yilbasi.jpg',
    preload: 'media/yilbasi-kutlama.webp',
    ld: [crumbs([[t(dil, 'Anasayfa'), anaYol(dil)], [t(dil, 'Yılbaşı Programı'), yol]])],
  };
}
