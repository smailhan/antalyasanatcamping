// @ts-check
import { defineConfig } from 'astro/config';
import vercel from '@astrojs/vercel';

// 012-A: sabit sayfalar derleme anında HTML olarak çıkar; eski adresler (.html) korunur.
// 012-C: etkinlik sayfaları (export const prerender = false) Vercel'de sunucuda üretilir ve
//        ISR ile ~5 dk önbelleğe alınır. Geri kalan her şey yine derleme anında üretilir.
export default defineConfig({
  site: 'https://www.antalyasanatcamping.com',
  output: 'static',
  // 012-D2: rezervasyon sayfaları her istekte üretilir (ISR'siz; fiyat/müsaitlik bayat kalmasın).
  adapter: vercel({ isr: { expiration: 300, exclude: ['/rezervasyon.html', '/en/booking.html'] } }),
  trailingSlash: 'ignore',
  build: {
    // 'preserve': adrasan.astro -> adrasan.html ve en/index.astro -> en/index.html
    // ('file' en/index.astro'yu en.html yapardı; eski adres /en/index.html olduğu için 'preserve').
    format: 'preserve',
    assets: '_astro',
  },
  // Eski HTML'deki boşluklar aynen kalsın (satır içi öğeler arası boşluk görünümü etkiler).
  compressHTML: false,
  devToolbar: { enabled: false },
  integrations: [formatiKoru()],
  // 012-D2: rezervasyon uç noktalarının kökü (siteFiyat, siteRezervasyon) DERLEME anında istemci betiğine gömülür.
  // Ör. SITE_FONKSIYON_KOK=https://europe-west1-<proje>.cloudfunctions.net ; yerelde sahte sunucu http://127.0.0.1:24323
  vite: {
    define: {
      __SITE_FONKSIYON_KOK__: JSON.stringify((process.env.SITE_FONKSIYON_KOK || '').replace(/\/+$/, '')),
    },
  },
});

/**
 * @astrojs/vercel, astro:config:setup'ta build.format'ı 'directory' yapar; bu, sabit sayfaları
 * /adrasan/index.html olarak çıkarıp eski /adrasan.html adreslerini bozar. Bu küçük entegrasyon
 * adaptörden sonra çalışıp 'preserve'i geri koyar. Sabit dosyalar .vercel/output/static'e yine
 * aynı adlarla kopyalanır ve Vercel'in "filesystem" adımında olduğu gibi sunulur.
 * @returns {import('astro').AstroIntegration}
 */
function formatiKoru() {
  return {
    name: 'camping:format-preserve',
    hooks: {
      'astro:config:setup': ({ updateConfig }) => {
        updateConfig({ build: { format: 'preserve' } });
      },
    },
  };
}
