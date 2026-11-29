/**
 * 012-D2: rezervasyon sayfasının saf mantığı (DOM'a ve Astro'ya bağlı değil; node:test ile doğrudan sınanır).
 * Bu dosya bilerek hiçbir şey içe aktarmaz: hem tarayıcı paketine (Vite) hem `node --experimental-strip-types`
 * ile birim testlerine aynen girer.
 *
 * Sözleşme: İş 012 "012-D sözleşmesi: sitede rezervasyon" (siteFiyat, siteRezervasyon).
 */

export type Dil = 'tr' | 'en';
export type Tur = 'konaklama' | 'paket';
export type Musaitlik = 'musait' | 'az' | 'dolu';

// ---------------------------------------------------------------------------------------------
// Telefon maskesi — İş 013 T2. Uygulamadaki kod/kurallar/src/telefon.ts (telefonMaskele, telefonHatasi)
// OKUNUP buraya bağımsız kopya olarak yazıldı; uygulama paketi içe aktarılmaz (K-03). Davranış aynıdır.
// ---------------------------------------------------------------------------------------------
export const TELEFON_RAKAM = 10;
export const YABANCI_TELEFON_EN_COK = 15;

/**
 * Telefon alanının giriş maskesi (her değişiklikte, yapıştırma dahil). Yalnız rakam kalır; baştaki 0, 90, +90
 * (ve 0090) atılır; en çok 10 rakam. + ile başlanırsa uluslararası biçim: + ve en çok 15 rakam (+90 yine Türkiye'ye döner).
 */
export function telefonMaskele(v: string): string {
  const s = v.trimStart();
  let r = s.replace(/\D/g, '');
  if (s.startsWith('+')) {
    if (!r.startsWith('90')) return '+' + r.slice(0, YABANCI_TELEFON_EN_COK);
    r = r.slice(2);
  }
  r = r.replace(/^0+/, '');
  if (r.startsWith('90')) r = r.slice(2).replace(/^0+/, '');
  return r.slice(0, TELEFON_RAKAM);
}

export const TELEFON_HATASI: Record<Dil, string> = {
  tr: 'Telefon numarasını başında 0 olmadan 10 rakam olarak yazın (5321234567).',
  en: 'Enter a Turkish mobile number as 10 digits without the leading 0 (5321234567), or a foreign number starting with +.',
};
export const YABANCI_TELEFON_HATASI: Record<Dil, string> = {
  tr: 'Telefon numarası yabancıysa + ile 8–15 rakam olmalı (ör. +4915123456789).',
  en: 'A foreign number must start with + followed by 8–15 digits (e.g. +4915123456789).',
};

/** Maskelenmiş değerin denetimi. Türkiye: 5 ile başlayan 10 rakam; yabancı: + ve 8–15 rakam. Geçerliyse null. */
export function telefonHatasi(v: string, dil: Dil = 'tr'): string | null {
  if (v.startsWith('+')) return /^\+[1-9]\d{7,14}$/.test(v) ? null : YABANCI_TELEFON_HATASI[dil];
  return /^5\d{9}$/.test(v) ? null : TELEFON_HATASI[dil];
}

// ---------------------------------------------------------------------------------------------
// Kapasite — İş 002 R2 / D-c: yetişkin + çocuk ≤ çadır adedi × tipin enCokKisi. Çocuk (0–12) kapasiteye sayılır.
// ---------------------------------------------------------------------------------------------
export interface KapasiteSonucu {
  kisi: number;
  sinir: number;
  asti: boolean;
  /** Bu kişi sayısı için gereken en az çadır (enCokKisi 0 ise 0). */
  gerekenCadir: number;
}

export function kapasite(enCokKisi: number, cadirSayisi: number, yetiskin: number, cocuk: number): KapasiteSonucu {
  const kisi = Math.max(0, yetiskin) + Math.max(0, cocuk);
  const sinir = Math.max(0, enCokKisi) * Math.max(0, cadirSayisi);
  return { kisi, sinir, asti: kisi > sinir, gerekenCadir: enCokKisi > 0 ? Math.ceil(kisi / enCokKisi) : 0 };
}

// ---------------------------------------------------------------------------------------------
// İstek kimliği — İş 009 (uygulamadaki useIstekKimligi ile aynı kural):
//  - form verisi (taslak) değişince yeni kimlik;
//  - aynı taslakla tekrar gönderim aynı kimliği kullanır (ağ hatasından sonra yeniden gönderim çift kayıt yapmaz);
//  - başarıdan sonra yenile() ile yeni kimlik (aynı bilgilerle ikinci, bilinçli bir rezervasyon ayrı kayıt olur).
// ---------------------------------------------------------------------------------------------
export interface IstekKimligi {
  al(taslak: unknown): string;
  yenile(): void;
}

export function istekKimligiOlustur(uret: () => string = () => crypto.randomUUID()): IstekKimligi {
  let son: { taslak: string; istekId: string } | null = null;
  return {
    al(taslak) {
      const simdi = JSON.stringify(taslak) ?? '';
      if (son === null || son.taslak !== simdi) son = { taslak: simdi, istekId: uret() };
      return son.istekId;
    },
    yenile() {
      son = { taslak: son?.taslak ?? '', istekId: uret() };
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Hata kodu -> metin (TR/EN). Sözleşme: siteFiyat `neden`, siteRezervasyon `hata`.
// ---------------------------------------------------------------------------------------------
export type FiyatNedeni = 'yerYok' | 'kapasite' | 'kapali' | 'gecersiz';
export type HataKodu = FiyatNedeni | 'sinir' | 'sunucu';

export const HATA_METNI: Record<HataKodu, Record<Dil, string>> = {
  yerYok: {
    tr: 'Seçtiğiniz tarihlerde bu çadır tipinde yeterli yer kalmadı. Başka bir tip ya da tarih deneyin.',
    en: 'There is not enough availability for this tent type on the selected dates. Please try another type or dates.',
  },
  kapasite: {
    tr: 'Kişi sayısı seçtiğiniz çadırlara sığmıyor. Çadır sayısını artırın ya da kişi sayısını azaltın.',
    en: 'The number of guests does not fit in the selected tents. Add a tent or reduce the number of guests.',
  },
  kapali: {
    tr: 'Bu tarihler ya da bu paket şu anda online satışa kapalı. Bilgi için bize WhatsApp\'tan yazın.',
    en: 'These dates or this package are not open for online booking right now. Please message us on WhatsApp.',
  },
  gecersiz: {
    tr: 'Bazı bilgiler eksik ya da geçersiz. Siteden tek rezervasyonda en çok 3 çadır ve 14 gece seçilebilir; daha büyük gruplar ya da uzun konaklama için WhatsApp\'tan yazın.',
    en: 'Some details are missing or invalid. Online bookings are limited to 3 tents and 14 nights; for larger groups or longer stays, message us on WhatsApp.',
  },
  sinir: {
    tr: 'Bugün için online rezervasyon sınırına ulaşıldı. Rezervasyonunuzu tamamlamak için bize WhatsApp\'tan yazın.',
    en: 'The daily limit for online bookings has been reached. Please message us on WhatsApp to complete your booking.',
  },
  sunucu: {
    tr: 'Beklenmeyen bir sorun oluştu, rezervasyon oluşturulamadı. Lütfen biraz sonra yeniden deneyin ya da bize WhatsApp\'tan yazın.',
    en: 'An unexpected error occurred and the booking could not be created. Please try again shortly or message us on WhatsApp.',
  },
};

/** Ağ hatası / yanıt alınamadı: rezervasyon sunucuda oluşmuş olabilir; aynı formu değiştirmeden göndermek güvenli (İş 009). */
export const AG_HATASI: Record<Dil, string> = {
  tr: 'Sunucudan yanıt alınamadı; rezervasyonunuz oluşmuş olabilir. Aynı formu değiştirmeden yeniden gönderebilirsiniz — çift kayıt oluşmaz.',
  en: 'We could not get a response from the server; your booking may have been created. You can resend the same form without changing anything — no duplicate booking will be made.',
};

/** Fiyat alınamadığında (siteFiyat ağ hatası) özet kutusundaki metin. */
export const FIYAT_AG_HATASI: Record<Dil, string> = {
  tr: 'Fiyat şu an alınamadı. Bağlantınızı kontrol edip seçiminizi yeniden deneyin.',
  en: 'The price could not be loaded right now. Check your connection and try again.',
};

const HATA_KODLARI = Object.keys(HATA_METNI) as HataKodu[];
export const hataKoduMu = (x: unknown): x is HataKodu => HATA_KODLARI.includes(x as HataKodu);

/**
 * Sunucunun hata koduna göre gösterilecek metin. Bilinen kodlar sitenin kendi TR/EN metniyle gösterilir;
 * bilinmeyen bir kod gelirse sunucunun `mesaj`ı (o dilde), o da yoksa genel sunucu metni.
 */
export function hataMetni(kod: unknown, dil: Dil, sunucuMesaji?: { tr?: string; en?: string } | null): string {
  if (hataKoduMu(kod)) return HATA_METNI[kod][dil];
  const m = sunucuMesaji?.[dil];
  return typeof m === 'string' && m.trim() ? m : HATA_METNI.sunucu[dil];
}

// ---------------------------------------------------------------------------------------------
// Para ve tarih biçimi
// ---------------------------------------------------------------------------------------------
/** 600000 kuruş -> "6.000 ₺" (TR) / "₺6,000" (EN). Sitenin etkinlikBicim.fiyat'ıyla aynı kalıp. */
export function tl(kurus: number, dil: Dil): string {
  const t = kurus / 100;
  const hane = Number.isInteger(t) ? 0 : 2;
  const s = new Intl.NumberFormat(dil === 'en' ? 'en-GB' : 'tr-TR', { minimumFractionDigits: hane, maximumFractionDigits: hane }).format(t);
  return dil === 'en' ? `₺${s}` : `${s} ₺`;
}

/** Kapora oranı (%): 324000 / 1080000 -> 30. */
export function kaporaYuzdesi(kaporaKurus: number, toplamKurus: number): number {
  return toplamKurus > 0 ? Math.round((kaporaKurus / toplamKurus) * 100) : 0;
}

const TARIH = /^\d{4}-\d{2}-\d{2}$/;
export const tarihMi = (s: unknown): s is string => typeof s === 'string' && TARIH.test(s) && !Number.isNaN(Date.parse(s));

/** "YYYY-AA-GG" iki tarih arasındaki gece sayısı (çıkış günü gece sayılmaz). */
export function geceSayisi(giris: string, cikis: string): number {
  if (!tarihMi(giris) || !tarihMi(cikis)) return 0;
  return Math.round((Date.parse(cikis) - Date.parse(giris)) / 864e5);
}

/** "2027-02-14" -> "14.02.2027" (TR) / "14 Feb 2027" (EN). */
export function kisaTarih(s: string, dil: Dil): string {
  if (!tarihMi(s)) return s;
  const [y, m, d] = s.split('-');
  if (dil === 'tr') return `${d}.${m}.${y}`;
  const AY = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${Number(d)} ${AY[Number(m) - 1]} ${y}`;
}

export function tarihAraligiKisa(giris: string, cikis: string, dil: Dil): string {
  return `${kisaTarih(giris, dil)} – ${kisaTarih(cikis, dil)}`;
}

/** Kapora son zamanı (ISO) -> Türkiye saatiyle "02.12.2026 23:59" (TR) / "2 Dec 2026, 23:59" (EN). */
export function sonZaman(iso: string, dil: Dil): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(d).map((x) => [x.type, x.value]),
  );
  if (dil === 'tr') return `${p.day}.${p.month}.${p.year} ${p.hour}:${p.minute}`;
  const AY = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${Number(p.day)} ${AY[Number(p.month) - 1]} ${p.year}, ${p.hour}:${p.minute}`;
}

/** IBAN dörtlü gruplar: "TR000000..." -> "TR00 0000 0000 ...". */
export function ibanBicim(iban: string): string {
  return iban.replace(/\s+/g, '').replace(/(.{4})(?=.)/g, '$1 ');
}

// ---------------------------------------------------------------------------------------------
// Ön seçim (adres parametreleri) ve istek gövdeleri
// ---------------------------------------------------------------------------------------------
export interface OnSecim {
  tur?: Tur;
  paketId?: string;
  etkinlik?: string;
  giris?: string;
  cikis?: string;
  yetiskin?: number;
  cocuk?: number;
  cadirSayisi?: number;
  tipId?: string;
}

const sayi = (s: string | null, en: number, ec: number): number | undefined => {
  if (s === null || !/^\d+$/.test(s)) return undefined;
  const n = Number(s);
  return n >= en && n <= ec ? n : undefined;
};

/** PY kararı (012-D2): siteden tek rezervasyonda en çok 3 çadır, en çok 14 gece. Uç noktalar da aynı sınırı uygular. */
export const SITE_SINIRI = { cadir: 3, gece: 14 } as const;
export const SINIR = { yetiskin: [1, 20], cocuk: [0, 20], cadirSayisi: [1, SITE_SINIRI.cadir] } as const;

/** "Daha büyük gruplar ya da uzun konaklama için WhatsApp'tan yazın" notu (sınıra gelindiğinde gösterilir). */
export const BUYUK_GRUP: Record<Dil, string> = {
  tr: 'Daha büyük gruplar ya da uzun konaklama için WhatsApp\'tan yazın',
  en: 'For larger groups or longer stays, message us on WhatsApp',
};

export interface SinirDurumu {
  /** Çadır sayısı üst sınırda (3). */
  cadirSinirda: boolean;
  /** Konaklama 14 gece ya da daha uzun (sınıra gelindi). */
  geceSinirda: boolean;
  /** Konaklama 14 geceden uzun: fiyat sorulmaz, gönderilmez (aralık kırpılmaz; ana sayfa formundan gelebilir). */
  geceAsti: boolean;
  /** Kişi sayısı 3 çadıra bile sığmıyor. */
  kapasiteSinirDisi: boolean;
}

export function sinirDurumu(s: Secim, enCokKisi = 0): SinirDurumu {
  const n = s.tur === 'konaklama' ? geceSayisi(s.giris, s.cikis) : 0;
  const kisi = s.yetiskin + s.cocuk;
  return {
    cadirSinirda: s.cadirSayisi >= SITE_SINIRI.cadir,
    geceSinirda: n >= SITE_SINIRI.gece,
    geceAsti: n > SITE_SINIRI.gece,
    kapasiteSinirDisi: enCokKisi > 0 && kisi > enCokKisi * SITE_SINIRI.cadir,
  };
}

/**
 * Uç nokta yanıtından hata kodu: gövdede `hata` varsa o; yoksa HTTP 415 (desteklenmeyen içerik türü) -> 'gecersiz'
 * (yalnız güvence; site her zaman JSON gönderir). Diğer durumlarda null (ağ/sunucu belirsizliği: İş 009 metni).
 */
export function yanitHataKodu(durum: number, govde: unknown): string | null {
  if (govde && typeof govde === 'object' && typeof (govde as { hata?: unknown }).hata === 'string') return (govde as { hata: string }).hata;
  if (durum === 415) return 'gecersiz';
  return null;
}

/**
 * Etkinlik sayfasından: ?paket=<id> ya da ?etkinlik=<slug> (paket seçili gelir).
 * Ana sayfanın #booking formundan: ?giris=YYYY-AA-GG&cikis=YYYY-AA-GG&yetiskin=2&cocuk=1 (konaklama).
 */
export function onSecimiOku(q: URLSearchParams): OnSecim {
  const o: OnSecim = {};
  const paket = q.get('paket')?.trim();
  const etkinlik = q.get('etkinlik')?.trim();
  if (paket) o.paketId = paket;
  if (etkinlik && /^[a-z0-9-]{1,80}$/.test(etkinlik)) o.etkinlik = etkinlik;
  const giris = q.get('giris');
  const cikis = q.get('cikis');
  if (tarihMi(giris)) o.giris = giris;
  if (tarihMi(cikis) && (!o.giris || cikis > o.giris)) o.cikis = cikis;
  const tur = q.get('tur');
  if (tur === 'konaklama' || tur === 'paket') o.tur = tur;
  else if (o.paketId || o.etkinlik) o.tur = 'paket';
  else if (o.giris || o.cikis) o.tur = 'konaklama';
  const y = sayi(q.get('yetiskin'), ...SINIR.yetiskin);
  const c = sayi(q.get('cocuk'), ...SINIR.cocuk);
  const t = sayi(q.get('cadir'), ...SINIR.cadirSayisi);
  if (y !== undefined) o.yetiskin = y;
  if (c !== undefined) o.cocuk = c;
  if (t !== undefined) o.cadirSayisi = t;
  const tip = q.get('tip')?.trim();
  if (tip && /^[A-Za-z0-9_-]{1,40}$/.test(tip)) o.tipId = tip;
  return o;
}

/** Ana sayfadaki "Misafir" seçeneği ("2 Yetişkin + 1 Çocuk" / "2 Adults + 1 Child") -> sayılar. */
export function misafirSecenegi(s: string): { yetiskin: number; cocuk: number } {
  const n = (s.match(/\d+/g) ?? []).map(Number);
  return { yetiskin: n[0] ?? 2, cocuk: n[1] ?? 0 };
}

export interface Secim {
  tur: Tur;
  paketId: string;
  tipId: string;
  giris: string;
  cikis: string;
  cadirSayisi: number;
  yetiskin: number;
  cocuk: number;
}

export interface Bilgiler {
  ad: string;
  telefon: string;
  eposta: string;
  not: string;
  kvkkOnay: boolean;
}

/** siteFiyat isteği: { tur, paketId?, tipId, giris?, cikis?, cadirSayisi, yetiskin, cocuk } — fazladan alan yok. */
export function fiyatIstegi(s: Secim): Record<string, unknown> {
  const g: Record<string, unknown> = { tur: s.tur };
  if (s.tur === 'paket') g.paketId = s.paketId;
  g.tipId = s.tipId;
  if (s.tur === 'konaklama') { g.giris = s.giris; g.cikis = s.cikis; }
  g.cadirSayisi = s.cadirSayisi;
  g.yetiskin = s.yetiskin;
  g.cocuk = s.cocuk;
  return g;
}

/** İstek kimliğinin bağlandığı taslak: gönderilecek her alan (istekId ve tuzak alanı hariç). */
export function rezervasyonTaslagi(s: Secim, b: Bilgiler, dil: Dil): Record<string, unknown> {
  const not = b.not.trim();
  const eposta = b.eposta.trim();
  return {
    ...fiyatIstegi(s),
    ad: b.ad.trim().replace(/\s+/g, ' '),
    telefon: b.telefon,
    // E-posta isteğe bağlı (PY kararı, İş 002 R1): boşsa alan hiç gönderilmez.
    ...(eposta ? { eposta } : {}),
    ...(not ? { not } : {}),
    kvkkOnay: b.kvkkOnay,
    dil,
  };
}

/** siteRezervasyon isteği: taslak + istekId + web (tuzak alanı; insan için her zaman ''). */
export function rezervasyonIstegi(taslak: Record<string, unknown>, istekId: string, web: string): Record<string, unknown> {
  return { ...taslak, istekId, web };
}

/** Seçim fiyat sorulabilecek kadar tamam mı? (Değilse istek gitmez.) */
export function secimTamamMi(s: Secim): boolean {
  if (!s.tipId) return false;
  if (s.tur === 'paket') return !!s.paketId;
  return geceSayisi(s.giris, s.cikis) >= 1;
}

// ---------------------------------------------------------------------------------------------
// Sonuç ekranı: WhatsApp hazır mesajı (D-b; e-posta yok)
// ---------------------------------------------------------------------------------------------
export function whatsappMesaji(o: { kod: string; ad: string; tarih: string; urun: string }, dil: Dil): string {
  return dil === 'en'
    ? `Hello, I made a booking on your website.\nBooking code: ${o.kod}\nName: ${o.ad}\nDates: ${o.tarih}\n${o.urun}\nI am sending the deposit receipt.`
    : `Merhaba, web sitenizden rezervasyon yaptım.\nRezervasyon kodu: ${o.kod}\nAd soyad: ${o.ad}\nTarih: ${o.tarih}\n${o.urun}\nKapora dekontunu gönderiyorum.`;
}

export function whatsappBaglantisi(numara: string, mesaj: string): string {
  return `https://wa.me/${numara.replace(/\D/g, '')}?text=${encodeURIComponent(mesaj)}`;
}

/** Basit e-posta denetimi (tarayıcının type=email kuralına yakın). */
export const epostaGecerli = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.trim());

// ---------------------------------------------------------------------------------------------
// Müsaitlik etiketi (D-a: kesin sayı yok; müsait / az kaldı / dolu)
// ---------------------------------------------------------------------------------------------
export interface KonaklamaDonemi {
  tipId: string;
  ilkGece: string;
  sonGece: string;
  kisiBasiGecelikKurus: number;
  musaitlik: Musaitlik;
}

const SIRA: Record<Musaitlik, number> = { musait: 0, az: 1, dolu: 2 };

/**
 * Konaklamada bir tipin seçilen tarihlerdeki etiketi: tarihlerin değdiği dönemlerin en kötüsü (her gece gerekir).
 * Tarih yoksa tipin dönemlerinin en iyisi. Seçilen gecelerden birine hiç dönem değmiyorsa 'yok' (o tarihte satışta değil).
 * Tipin hiç dönemi yoksa null (konaklamada listelenmez).
 */
export function konaklamaMusaitligi(donemler: KonaklamaDonemi[], tipId: string, giris: string, cikis: string): Musaitlik | 'yok' | null {
  const d = donemler.filter((x) => x.tipId === tipId);
  if (!d.length) return null;
  const n = geceSayisi(giris, cikis);
  if (n < 1) return d.reduce<Musaitlik>((en, x) => (SIRA[x.musaitlik] < SIRA[en] ? x.musaitlik : en), 'dolu');
  let kotu: Musaitlik = 'musait';
  const bas = Date.parse(giris);
  for (let i = 0; i < n; i++) {
    const gece = new Date(bas + i * 864e5).toISOString().slice(0, 10);
    const kapsayan = d.filter((x) => x.ilkGece <= gece && gece <= x.sonGece);
    if (!kapsayan.length) return 'yok';
    for (const x of kapsayan) if (SIRA[x.musaitlik] > SIRA[kotu]) kotu = x.musaitlik;
  }
  return kotu;
}

/** Konaklamada seçilebilecek en erken giriş ve en geç çıkış (date alanlarının min/max'ı). */
export function konaklamaAraligi(donemler: KonaklamaDonemi[], bugun: string): { min: string; max: string } | null {
  if (!donemler.length) return null;
  const ilk = donemler.map((x) => x.ilkGece).sort()[0];
  const son = donemler.map((x) => x.sonGece).sort().at(-1) as string;
  const max = new Date(Date.parse(son) + 864e5).toISOString().slice(0, 10);
  return { min: ilk > bugun ? ilk : bugun, max };
}
