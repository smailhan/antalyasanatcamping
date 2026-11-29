/**
 * 012-D2: yeni sayfaların SEO verisi (biçim sabit sayfalarınkiyle aynı: SeoHead + jsonLd).
 * - /rezervasyon.html <-> /en/booking.html
 * - /kvkk.html <-> /en/privacy.html (yer tutucu aydınlatma metni; İş 014 C7'de gerçek metin gelir)
 */
import { BASE, crumbs, type SayfaSeo } from './seo';
import type { Dil } from '../i18n/ceviri';

const anaYol = (dil: Dil) => (dil === 'en' ? 'en/' : '');
const ANA = { tr: 'Anasayfa', en: 'Home' };

export function rezervasyonSeo(dil: Dil): SayfaSeo {
  const yol = dil === 'en' ? 'en/booking.html' : 'rezervasyon.html';
  const ad = dil === 'en' ? 'Booking' : 'Rezervasyon';
  return {
    lang: dil,
    alt: { tr: 'rezervasyon.html', en: 'en/booking.html' },
    path: yol,
    title: dil === 'en'
      ? 'Book a Tent or Event Package | Ay Işığım Camping – Adrasan – Karaöz'
      : 'Rezervasyon: Çadır ve Etkinlik Paketi | Ay Işığım Camping – Adrasan – Karaöz',
    desc: dil === 'en'
      ? 'Book your tent or event package at Ay Işığım Camping online: choose dates, tent type and guests, see the price and deposit instantly.'
      : 'Ay Işığım Camping online rezervasyon: tarih, çadır tipi ve kişi sayısını seçin; toplam tutarı ve kaporayı hemen görün, kodunuzu alın.',
    image: 'media/og-anasayfa.jpg',
    preload: 'media/orman-platformu.webp',
    ld: [
      { '@type': 'WebPage', name: ad, url: BASE + yol, about: { '@id': BASE + anaYol(dil) + '#campground' } },
      crumbs([[ANA[dil], anaYol(dil)], [ad, yol]]),
    ],
  };
}

export function kvkkSeo(dil: Dil): SayfaSeo {
  const yol = dil === 'en' ? 'en/privacy.html' : 'kvkk.html';
  const ad = dil === 'en' ? 'Privacy Notice' : 'KVKK Aydınlatma Metni';
  return {
    lang: dil,
    alt: { tr: 'kvkk.html', en: 'en/privacy.html' },
    path: yol,
    title: `${ad} | Ay Işığım Camping`,
    desc: dil === 'en'
      ? 'How Ay Işığım Camping processes personal data for bookings (Turkish Personal Data Protection Law, KVKK). Draft text.'
      : 'Ay Işığım Camping rezervasyon için kişisel verilerin işlenmesine ilişkin aydınlatma metni (6698 sayılı KVKK). Taslak metin.',
    image: 'media/og-anasayfa.jpg',
    preload: 'media/hero-kamp.webp',
    ld: [crumbs([[ANA[dil], anaYol(dil)], [ad, yol]])],
  };
}
