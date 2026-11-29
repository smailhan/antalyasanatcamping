/** 012-C: sunucuda üretilen etkinlik sayfalarının ortak yardımcıları. */
import type { Dil } from '../i18n/ceviri';
import type { SayfaSeo } from './seo';

/**
 * Sondaki eğik çizgi göreli bağlantıları bozar (/etkinlikler/ altında "media/..." yanlış çözülür);
 * bu yüzden /etkinlik/x/ -> /etkinlik/x kalıcı yönlendirilir. Gerekmiyorsa null.
 */
export function egikCizgiYonlendirmesi(yol: string): string | null {
  return yol.length > 1 && yol.endsWith('/') ? yol.replace(/\/+$/, '') : null;
}

/** Bulunamayan etkinlik / veri yok sayfasının SEO'su (indekslenmez). */
export function yokSeo(dil: Dil, yol: string): SayfaSeo {
  return {
    lang: dil,
    alt: { tr: 'etkinlikler', en: 'en/events' },
    path: yol,
    title: (dil === 'en' ? 'Program coming soon' : 'Program yakında açıklanacak') + ' | Ay Işığım Camping',
    desc: dil === 'en'
      ? 'Our event calendar will be here soon. Contact Ay Işığım Camping for details.'
      : 'Etkinlik takvimimiz yakında burada olacak. Bilgi için Ay Işığım Camping ile iletişime geçin.',
    image: 'media/og-yilbasi.jpg',
    preload: 'media/hero-kamp.webp',
    robots: 'noindex',
    ld: [],
  };
}
