/**
 * Sayfa başına SEO verisi: eski sitenin tools/seo.py dosyasının birebir TypeScript karşılığı.
 * Başlık, açıklama, canonical, hreflang, og:*, twitter:* ve JSON-LD buradan üretilir.
 * Değiştirmeden önce: araclar/seo-karsilastir.mjs eski site ile farkı gösterir.
 */
import { scriptJson } from './guvenliJson.ts';

export const BASE = 'https://www.antalyasanatcamping.com/'; // alan adı değişirse burası ve sitemap.xml
export const SITE = 'Ay Işığım Camping';
export const MAPS = 'https://share.google/JYuN6UrHctorHqvwz';

export const ADDRESS = {
  '@type': 'PostalAddress',
  streetAddress: 'Karaöz Caddesi, Mavikent',
  addressLocality: 'Kumluca',
  addressRegion: 'Antalya',
  postalCode: '07390',
  addressCountry: 'TR',
};

const ozellikler = (adlar: string[]) =>
  adlar.map((name) => ({ '@type': 'LocationFeatureSpecification', name, value: true }));

const CAMP = {
  '@type': 'Campground',
  '@id': BASE + '#campground',
  name: SITE,
  alternateName: ['Ayışığım Sanat Kampı', 'Ay Işığım Camping - Kumluca Kamp Alanı'],
  url: BASE,
  logo: BASE + 'media/logo-400.webp',
  image: [BASE + 'media/hero-kamp.webp', BASE + 'media/hero-aile.webp', BASE + 'media/hero-gece.webp'],
  description:
    "Kumluca Mavikent'te, Adrasan ile Karaöz arasında çam ormanının içinde kamp ve glamping alanı. Ahşap platformlu kiralık çadırlar, yılbaşı sanat kampı ve Adrasan koylarına yakın konum.",
  address: ADDRESS,
  hasMap: MAPS,
  sameAs: ['https://www.instagram.com/ayisigimcamping/', 'https://www.facebook.com/people/Ayisigimcamping/61588901115402/'],
  telephone: '+90 536 579 43 98',
  email: 'info@ayisigimcamping.com',
  priceRange: '₺₺',
  amenityFeature: ozellikler(['Kiralık çadır', 'Kamp ateşi alanı', 'Sıcak duş', 'Wi-Fi', 'Restoran', 'Elektrik', 'Otopark']),
};

const CAMP_EN = {
  ...CAMP,
  '@id': BASE + 'en/#campground',
  url: BASE + 'en/',
  description:
    'A camping and glamping site in the pine forest in Mavikent, Kumluca, between Adrasan and Karaöz on the Lycian coast of Antalya. Rental tents on wooden platforms, a New Year art camp and easy access to hidden bays.',
  amenityFeature: ozellikler(['Rental tents', 'Campfire area', 'Hot showers', 'Wi-Fi', 'Restaurant', 'Electricity', 'Parking']),
};

export function crumbs(items: [string, string][]) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map(([n, u], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: BASE + u })),
  };
}

function itemList(name: string, adlar: string[]) {
  return {
    '@type': 'ItemList',
    name,
    itemListElement: adlar.map((n, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      item: { '@type': 'TouristAttraction', name: n },
    })),
  };
}

// Veri (siteVerisi) yokken /yilbasi.html'in sabit Event nesnesi. Veri varken src/veri/etkinlikSeo.ts üretir.
function yilbasiEtkinligi(o: { name: string; description: string; organizerUrl: string; url: string }) {
  return {
    '@type': 'Event',
    name: o.name,
    description: o.description,
    startDate: '2026-12-31',
    endDate: '2027-01-03',
    eventStatus: 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    image: [BASE + 'media/yilbasi-kutlama.webp', BASE + 'media/hero-gece.webp'],
    location: { '@type': 'Place', name: SITE, address: ADDRESS },
    organizer: { '@type': 'Organization', name: SITE, url: o.organizerUrl },
    url: o.url,
  };
}

export interface SayfaSeo {
  lang: 'tr' | 'en';
  /** en null: sayfanın İngilizcesi yok, hreflang en yazılmaz (012-C). */
  alt: { tr: string; en: string | null };
  path: string;
  title: string;
  desc: string;
  /** BASE'e göreli ya da mutlak (http...) adres. */
  image: string;
  /** og:image:width/height (1200x630) yazılsın mı; veriden gelen görsellerde boyut bilinmez. Varsayılan: evet. */
  imageBoyut?: boolean;
  /** Sayfaya göreli ya da mutlak/kök adres. */
  preload: string;
  /** ör. 'noindex' (bulunamayan etkinlik). */
  robots?: string;
  ld: object[];
}

/** Anahtar: dist/ içindeki çıktı dosyası (eski sitedeki dosya adıyla aynı). */
export const SAYFALAR = {
  'index.html': {
    lang: 'tr', alt: { tr: '', en: 'en/' },
    path: '',
    title: 'Ay Işığım Camping | Adrasan – Karaöz Kamp ve Glamping Alanı, Kumluca',
    desc: "Kumluca Mavikent'te, Adrasan ile Karaöz arasında çam ormanında kamp ve glamping. Platformlu kiralık çadırlar, yılbaşı sanat kampı, saklı koylara yakın konum.",
    image: 'media/og-anasayfa.jpg',
    preload: 'media/hero-kamp.webp',
    ld: [{ '@type': 'WebSite', '@id': BASE + '#website', name: SITE, url: BASE, inLanguage: 'tr-TR' }, CAMP],
  },
  'yilbasi.html': {
    lang: 'tr', alt: { tr: 'yilbasi.html', en: 'en/new-year.html' },
    path: 'yilbasi.html',
    title: 'Yılbaşı Kamp Programı 2026–2027 | Adrasan – Karaöz | Ay Işığım Camping',
    desc: "31 Aralık 2026 – 3 Ocak 2027: Adrasan – Karaöz'de 3 gece 4 günlük yılbaşı sanat kampı. Gala gecesi, canlı müzik, sanat atölyeleri, pilates ve Likya Yolu.",
    image: 'media/og-yilbasi.jpg',
    preload: 'media/yilbasi-kutlama.webp',
    ld: [
      yilbasiEtkinligi({
        name: 'Yılbaşı Sanat Kampı 2026–2027',
        description:
          '3 gece 4 günlük yılbaşı programı: gala gecesi, canlı müzik, deri, soya mumu ve kurutulmuş çiçek atölyeleri, sabah pilatesi ve Likya Yolu yürüyüşü.',
        organizerUrl: BASE,
        url: BASE + 'yilbasi.html',
      }),
      crumbs([['Anasayfa', ''], ['Yılbaşı Programı', 'yilbasi.html']]),
    ],
  },
  'adrasan.html': {
    lang: 'tr', alt: { tr: 'adrasan.html', en: 'en/adrasan.html' },
    path: 'adrasan.html',
    title: "Adrasan'da Gezilecek Yerler: Koylar, Plajlar ve Rotalar | Ay Işığım Camping",
    desc: "Adrasan ve Karaöz'de gezilecek 20 yer: Suluada, Korsan Koyu, Gelidonya Feneri, Olimpos, Yanartaş, Çıralı ve tekneyle ulaşılan saklı koylar.",
    image: 'media/og-adrasan.jpg',
    preload: 'media/adrasan-koy.webp',
    ld: [
      itemList("Adrasan'da gezilecek yerler", [
        'Suluada', 'Gelidonya Feneri', 'Olimpos Antik Kenti', 'Yanartaş (Chimaera)',
        'Adrasan Plajı', 'Karaöz', 'Olimpos Plajı', 'Çıralı Plajı', 'Adrasan Kalesi',
        'Akseki Koyu', 'Korsan Koyu', 'Akvaryum Koyu', 'Porto Ceneviz Koyu',
        'Çift Gözlü Mağara', 'Balıkçı Koyu', 'Hacivat Koyu', 'Papaz Koyu',
        'Hurmalık Koyu', 'Sazak Koyu', 'Musa Dağı',
      ]),
      crumbs([['Anasayfa', ''], ['Adrasan Rehberi', 'adrasan.html']]),
    ],
  },
  'iletisim.html': {
    lang: 'tr', alt: { tr: 'iletisim.html', en: 'en/contact.html' },
    path: 'iletisim.html',
    title: 'İletişim ve Yol Tarifi | Ay Işığım Camping – Mavikent, Kumluca',
    desc: 'Ay Işığım Camping iletişim, harita ve yol tarifi: Mavikent, Karaöz Caddesi, Kumluca / Antalya. Rezervasyon ve yılbaşı programı için bize yazın.',
    image: 'media/og-iletisim.jpg',
    preload: 'media/hero-aile.webp',
    ld: [
      { '@type': 'ContactPage', name: 'İletişim', url: BASE + 'iletisim.html', about: { '@id': BASE + '#campground' } },
      CAMP,
      crumbs([['Anasayfa', ''], ['İletişim', 'iletisim.html']]),
    ],
  },
  'en/index.html': {
    lang: 'en', alt: { tr: '', en: 'en/' },
    path: 'en/',
    title: 'Ay Işığım Camping | Glamping & Campsite in Adrasan – Karaöz, Antalya',
    desc: 'Camping and glamping in the pine forest between Adrasan and Karaöz, Antalya. Rental tents on wooden platforms, a New Year art camp and hidden bays nearby.',
    image: 'media/og-anasayfa.jpg',
    preload: 'media/hero-kamp.webp',
    ld: [{ '@type': 'WebSite', '@id': BASE + 'en/#website', name: SITE, url: BASE + 'en/', inLanguage: 'en' }, CAMP_EN],
  },
  'en/new-year.html': {
    lang: 'en', alt: { tr: 'yilbasi.html', en: 'en/new-year.html' },
    path: 'en/new-year.html',
    title: 'New Year Camp 2026–2027 in Adrasan – Karaöz, Antalya | Ay Işığım Camping',
    desc: '31 Dec 2026 – 3 Jan 2027: a 3-night New Year art camp in Adrasan – Karaöz. Gala night with live music, art workshops, Pilates and Lycian Way hikes.',
    image: 'media/og-yilbasi.jpg',
    preload: 'media/yilbasi-kutlama.webp',
    ld: [
      yilbasiEtkinligi({
        name: 'New Year Art Camp 2026–2027',
        description:
          'A 3-night New Year program: gala night, live music, leather, soy candle and pressed flower workshops, morning Pilates and Lycian Way hikes.',
        organizerUrl: BASE + 'en/',
        url: BASE + 'en/new-year.html',
      }),
      crumbs([['Home', 'en/'], ['New Year Program', 'en/new-year.html']]),
    ],
  },
  'en/adrasan.html': {
    lang: 'en', alt: { tr: 'adrasan.html', en: 'en/adrasan.html' },
    path: 'en/adrasan.html',
    title: 'Things to Do in Adrasan: Bays, Beaches & Trails | Ay Işığım Camping',
    desc: '20 places to visit around Adrasan and Karaöz: Suluada, Pirate Bay, Gelidonya Lighthouse, Olympos, Yanartaş (Chimaera), Çıralı and secluded bays.',
    image: 'media/og-adrasan.jpg',
    preload: 'media/adrasan-koy.webp',
    ld: [
      itemList('Places to visit in Adrasan', [
        'Suluada', 'Gelidonya Lighthouse', 'Ancient City of Olympos', 'Yanartaş (Chimaera)',
        'Adrasan Beach', 'Karaöz', 'Olympos Beach', 'Çıralı Beach', 'Adrasan Castle',
        'Akseki Bay', 'Pirate Bay (Korsan Koyu)', 'Aquarium Bay', 'Porto Genovese Bay',
        'Twin-Eyed Cave', "Fisherman's Bay", 'Hacivat Bay', 'Papaz Bay',
        'Hurmalık Bay', 'Sazak Bay', 'Mount Musa',
      ]),
      crumbs([['Home', 'en/'], ['Adrasan Guide', 'en/adrasan.html']]),
    ],
  },
  'en/contact.html': {
    lang: 'en', alt: { tr: 'iletisim.html', en: 'en/contact.html' },
    path: 'en/contact.html',
    title: 'Contact & Directions | Ay Işığım Camping – Mavikent, Kumluca, Antalya',
    desc: 'Contact details, map and directions for Ay Işığım Camping: Mavikent, Karaöz Street, Kumluca / Antalya. Message us about bookings and the New Year program.',
    image: 'media/og-iletisim.jpg',
    preload: 'media/hero-aile.webp',
    ld: [
      { '@type': 'ContactPage', name: 'Contact', url: BASE + 'en/contact.html', about: { '@id': BASE + 'en/#campground' } },
      CAMP_EN,
      crumbs([['Home', 'en/'], ['Contact', 'en/contact.html']]),
    ],
  },
} satisfies Record<string, SayfaSeo>;

export type SayfaAnahtari = keyof typeof SAYFALAR;

/**
 * seo.py head_block içindeki JSON-LD biçimi: 2 boşluk girinti, her satır 2 boşlukla içeri.
 * 012-D2 takip (B-1): <, > ve & JSON kaçışıyla (<, >, &) yazılır; veriden gelen metin
 * (etkinlik adı/özeti) "</script>" ile bloğu kapatıp betik çalıştıramaz. JSON.parse sonucu aynıdır.
 */
export function jsonLd(cfg: SayfaSeo): string {
  const ld = scriptJson({ '@context': 'https://schema.org', '@graph': cfg.ld }, 2);
  return '\n' + ld.split('\n').map((l) => '  ' + l).join('\n') + '\n  ';
}
