/**
 * 012-D2 birim testleri (node:test): telefon maskesi, kapasite, istek kimliği, hata kodu -> metin, Yılbaşı (012-C devri a),
 * girisBaslik (012-C devri b), ön seçim ve istek gövdeleri.
 * Koşum: pnpm test
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  telefonMaskele, telefonHatasi, kapasite, istekKimligiOlustur, hataMetni, HATA_METNI, AG_HATASI, hataKoduMu,
  onSecimiOku, fiyatIstegi, rezervasyonTaslagi, rezervasyonIstegi, secimTamamMi, misafirSecenegi, tl, kaporaYuzdesi,
  sonZaman, ibanBicim, whatsappMesaji, whatsappBaglantisi, konaklamaMusaitligi, geceSayisi, type Secim,
  SITE_SINIRI, SINIR, BUYUK_GRUP, sinirDurumu, yanitHataKodu,
} from '../src/rezervasyon/mantik.ts';
import { veriyiCozumle, yilbasiDurumu, bosVeri } from '../src/veri/siteVerisi.ts';
import { girisBolumu } from '../src/veri/etkinlikBicim.ts';

const ornek = () => JSON.parse(readFileSync(new URL('../test-veri/siteVerisi.json', import.meta.url), 'utf8'));

// ---------- telefon maskesi (İş 013 T2; uygulamanın kurallar/test/telefon.test.ts vakaları) ----------
test('telefon maskesi: baştaki 0 / 90 / +90 / 0090 atılır, yalnız rakam, en çok 10 rakam', () => {
  const vakalar: [string, string][] = [
    ['0532 123 45 67', '5321234567'], ['(0532) 123-45-67', '5321234567'], ['+90 532 123 45 67', '5321234567'],
    ['+905321234567', '5321234567'], ['905321234567', '5321234567'], ['0090 532 123 45 67', '5321234567'],
    ['5a3b2c1234567', '5321234567'], ['tel: 0532 123 45 67', '5321234567'], ['53212345678', '5321234567'],
    ['', ''], ['0', ''], ['53', '53'], ['532 1', '5321'],
  ];
  for (const [g, b] of vakalar) assert.equal(telefonMaskele(g), b, g);
});

test('telefon maskesi: + ile başlanırsa yabancı numara (+ ve en çok 15 rakam); +90 Türkiye\'ye döner', () => {
  assert.equal(telefonMaskele('+49 151 2345 6789'), '+4915123456789');
  assert.equal(telefonMaskele('+'), '+');
  assert.equal(telefonMaskele('+44 (20) 7946-0958'), '+442079460958');
  assert.equal(telefonMaskele('+1234567890123456789'), '+123456789012345');
  for (const v of ['5321234567', '532', '+4915123456789', '']) assert.equal(telefonMaskele(v), v, 'kararlı: ' + v);
});

test('telefon denetimi: geçerli TR / yabancı null; eksik ya da yanlış numara TR ve EN mesaj alır', () => {
  for (const v of ['5321234567', '+4915123456789', '+12345678']) assert.equal(telefonHatasi(v), null, v);
  for (const v of ['', '532123456', '4321234567', '+1234567', '+']) {
    assert.match(telefonHatasi(v) ?? '', /Telefon numarası/, v);
    assert.ok((telefonHatasi(v, 'en') ?? '').length > 10, 'EN ' + v);
  }
  assert.ok(telefonHatasi('532123456')!.includes('5321234567'));
  assert.ok(telefonHatasi('+1234567', 'en')!.startsWith('A foreign number'));
});

// ---------- kapasite (İş 002 R2, D-c) ----------
test('kapasite: enCokKisi × çadır; çocuklar sayılır', () => {
  assert.deepEqual(kapasite(4, 1, 2, 2), { kisi: 4, sinir: 4, asti: false, gerekenCadir: 1 });
  assert.deepEqual(kapasite(4, 1, 2, 3), { kisi: 5, sinir: 4, asti: true, gerekenCadir: 2 });
  assert.deepEqual(kapasite(4, 2, 2, 3), { kisi: 5, sinir: 8, asti: false, gerekenCadir: 2 });
  assert.equal(kapasite(3, 1, 4, 0).asti, true, 'yalnız yetişkin de aşabilir');
  assert.equal(kapasite(3, 1, 1, 2).asti, false, 'sınırda: 3 = 3');
  assert.equal(kapasite(3, 1, 1, 3).asti, true, 'tek çocuk farkı aşar');
});

// ---------- istek kimliği (İş 009) ----------
test('istek kimliği: aynı form aynı kimlik; form değişince yeni; başarıdan sonra yenile() yeni kimlik', () => {
  let n = 0;
  const k = istekKimligiOlustur(() => `id-${++n}`);
  const t1 = { tipId: 'luks', ad: 'Elif' };
  const a = k.al(t1);
  assert.equal(a, 'id-1');
  assert.equal(k.al({ ...t1 }), a, 'ağ hatasından sonra aynı form: aynı kimlik');
  const b = k.al({ tipId: 'luks', ad: 'Elif Y' });
  assert.notEqual(b, a, 'form değişti: yeni kimlik');
  assert.equal(k.al(t1), 'id-3', 'eski forma dönmek de yeni kimliktir (son taslak değişti)');
  k.yenile();
  const c = k.al(t1);
  assert.notEqual(c, 'id-3', 'başarıdan sonra aynı bilgiler: yeni kimlik');
  assert.equal(k.al(t1), c, 'yenilemeden sonra yine kararlı');
});

test('istek kimliği: varsayılan üretici crypto.randomUUID', () => {
  const k = istekKimligiOlustur();
  assert.match(k.al({ a: 1 }), /^[0-9a-f-]{36}$/);
});

// ---------- hata kodu -> metin ----------
test('hata kodları: sözleşmedeki 6 kodun hepsinin TR ve EN metni var ve birbirinden farklı', () => {
  const kodlar = ['gecersiz', 'yerYok', 'kapasite', 'kapali', 'sinir', 'sunucu'];
  assert.deepEqual(Object.keys(HATA_METNI).sort(), [...kodlar].sort());
  for (const k of kodlar) {
    assert.ok(hataKoduMu(k));
    assert.equal(hataMetni(k, 'tr'), HATA_METNI[k as keyof typeof HATA_METNI].tr);
    assert.equal(hataMetni(k, 'en'), HATA_METNI[k as keyof typeof HATA_METNI].en);
    assert.notEqual(hataMetni(k, 'tr'), hataMetni(k, 'en'));
  }
  assert.equal(new Set(kodlar.map((k) => hataMetni(k, 'tr'))).size, kodlar.length);
  assert.match(hataMetni('yerYok', 'tr'), /yer/);
  assert.match(hataMetni('sinir', 'en'), /limit/);
});

test('hata kodları: bilinmeyen kod sunucu mesajına, o da yoksa genel sunucu metnine düşer', () => {
  assert.equal(hataMetni('yeniKod', 'tr', { tr: 'Sunucudan', en: 'From server' }), 'Sunucudan');
  assert.equal(hataMetni('yeniKod', 'en', { tr: 'Sunucudan', en: 'From server' }), 'From server');
  assert.equal(hataMetni('yeniKod', 'tr'), HATA_METNI.sunucu.tr);
  assert.equal(hataMetni(undefined, 'en', null), HATA_METNI.sunucu.en);
});

test('ağ hatası metni: İş 009 metni TR aynen, EN karşılığı', () => {
  assert.equal(AG_HATASI.tr, 'Sunucudan yanıt alınamadı; rezervasyonunuz oluşmuş olabilir. Aynı formu değiştirmeden yeniden gönderebilirsiniz — çift kayıt oluşmaz.');
  assert.match(AG_HATASI.en, /no duplicate booking/);
});

// ---------- Yılbaşı (012-C devri a) ----------
test('Yılbaşı: veri var + Yılbaşı etkinliği var -> etkinlik', () => {
  const v = veriyiCozumle(ornek());
  assert.equal(yilbasiDurumu(v, 'tr'), 'etkinlik');
  assert.equal(yilbasiDurumu(v, 'en'), 'etkinlik');
});

test('Yılbaşı: veri alındı ama Yılbaşı etkinliği yok -> "yakinda" (eski programa DÜŞMEZ)', () => {
  const ham = ornek();
  ham.etkinlikler = ham.etkinlikler.filter((e: { slug: string }) => !e.slug.startsWith('yilbasi'));
  const v = veriyiCozumle(ham);
  assert.equal(v._hata, undefined);
  assert.equal(yilbasiDurumu(v, 'tr'), 'yakinda');
  assert.equal(yilbasiDurumu(v, 'en'), 'yakinda');
  // Yayına alma düzeltmesi: hiç etkinlik yokken sabit programın tarihi geçmediyse sabit içerik, geçtiyse "yakında".
  assert.equal(yilbasiDurumu(veriyiCozumle({ ...ornek(), etkinlikler: [] }), 'tr', '2026-11-29'), 'sabit', 'hiç etkinlik yok, tarih geçmedi');
  assert.equal(yilbasiDurumu(veriyiCozumle({ ...ornek(), etkinlikler: [] }), 'tr', '2027-01-03'), 'sabit', 'son gün');
  assert.equal(yilbasiDurumu(veriyiCozumle({ ...ornek(), etkinlikler: [] }), 'tr', '2027-01-04'), 'yakinda', 'hiç etkinlik yok, tarih geçti');
});

test('Yılbaşı: Türkçe Yılbaşı var ama en: null -> İngilizcede "yakinda"', () => {
  const ham = ornek();
  ham.etkinlikler[0].en = null;
  const v = veriyiCozumle(ham);
  assert.equal(yilbasiDurumu(v, 'tr'), 'etkinlik');
  assert.equal(yilbasiDurumu(v, 'en'), 'yakinda');
});

test('Yılbaşı: veri alınamadı (adres yok, ağ hatası, bozuk/yanlış sürüm) -> bugünkü sabit içerik', () => {
  assert.equal(yilbasiDurumu(bosVeri('SITE_VERI_URL tanımlı değil'), 'tr'), 'sabit');
  assert.equal(yilbasiDurumu(bosVeri('ağ hatası: fetch failed'), 'en'), 'sabit');
  assert.equal(yilbasiDurumu(veriyiCozumle({ surum: 2 }), 'tr'), 'sabit');
});

// ---------- girisBaslik (012-C devri b) ----------
test('girisBaslik: doluysa başlık odur, ilk paragraf kuralı devreye girmez (tüm paragraflar metin)', () => {
  const g = girisBolumu('Kısa başlık gibi satır\n\nİkinci paragraf.', 'Özet cümlesi. Devamı.', 'Veriden gelen başlık');
  assert.deepEqual(g, { baslik: 'Veriden gelen başlık', paragraflar: ['Kısa başlık gibi satır', 'İkinci paragraf.'] });
});

test('girisBaslik: boşsa (eski veri) eski kural aynen', () => {
  assert.equal(girisBolumu('Kısa başlık\n\nMetin.', 'Özet.', '').baslik, 'Kısa başlık');
  assert.equal(girisBolumu('Kısa başlık\n\nMetin.', 'Özet.', '   ').baslik, 'Kısa başlık');
  assert.equal(girisBolumu('Tek paragraf.', 'İlk cümle burada. İkinci.').baslik, 'İlk cümle burada');
});

test('girisBaslik: sözleşmeden okunur; yoksa boş dize; örnek veride Yılbaşı başlığı bugünkü sayfadaki gibi', () => {
  const v = veriyiCozumle(ornek());
  const y = v.etkinlikler.find((e) => e.slug === 'yilbasi-2026')!;
  assert.equal(y.tr.girisBaslik, 'Yeni yıla doğanın kalbinde merhaba deyin');
  assert.equal(y.en!.girisBaslik, 'Welcome the New Year in the heart of nature');
  const g = girisBolumu(y.tr.aciklama, y.tr.ozet, y.tr.girisBaslik);
  assert.equal(g.baslik, 'Yeni yıla doğanın kalbinde merhaba deyin');
  assert.match(g.paragraflar[0], /^Çam ormanının içindeki çadırlarımızda/);
  const ham = ornek();
  delete ham.etkinlikler[0].tr.girisBaslik;
  assert.equal(veriyiCozumle(ham).etkinlikler[0].tr.girisBaslik, '');
});

// ---------- ön seçim, istek gövdeleri, biçim ----------
test('ön seçim: ?paket / ?etkinlik paketi seçer; ana sayfa formu tarihleri ve kişileri taşır', () => {
  assert.deepEqual(onSecimiOku(new URLSearchParams('paket=abc')), { paketId: 'abc', tur: 'paket' });
  assert.deepEqual(onSecimiOku(new URLSearchParams('etkinlik=sanat-haftasi-2027')), { etkinlik: 'sanat-haftasi-2027', tur: 'paket' });
  assert.deepEqual(
    onSecimiOku(new URLSearchParams('tur=konaklama&giris=2027-02-14&cikis=2027-02-17&yetiskin=2&cocuk=1')),
    { giris: '2027-02-14', cikis: '2027-02-17', tur: 'konaklama', yetiskin: 2, cocuk: 1 },
  );
  // Geçersiz değerler yok sayılır
  assert.deepEqual(onSecimiOku(new URLSearchParams('giris=2027-02-17&cikis=2027-02-14&yetiskin=0&cocuk=99&etkinlik=<x>')), { giris: '2027-02-17', tur: 'konaklama' });
  assert.deepEqual(misafirSecenegi('2 Yetişkin + 1 Çocuk'), { yetiskin: 2, cocuk: 1 });
  assert.deepEqual(misafirSecenegi('3 Adults'), { yetiskin: 3, cocuk: 0 });
});

test('istek gövdeleri: sözleşmedeki alanlar; tutar istemciden gitmez; istekId ve web eklenir', () => {
  const k: Secim = { tur: 'konaklama', paketId: 'p1', tipId: 'luks', giris: '2027-02-14', cikis: '2027-02-17', cadirSayisi: 1, yetiskin: 2, cocuk: 1 };
  assert.deepEqual(fiyatIstegi(k), { tur: 'konaklama', tipId: 'luks', giris: '2027-02-14', cikis: '2027-02-17', cadirSayisi: 1, yetiskin: 2, cocuk: 1 });
  const p: Secim = { ...k, tur: 'paket' };
  assert.deepEqual(fiyatIstegi(p), { tur: 'paket', paketId: 'p1', tipId: 'luks', cadirSayisi: 1, yetiskin: 2, cocuk: 1 });
  const t = rezervasyonTaslagi(k, { ad: '  Elif   Yılmaz ', telefon: '5321234567', eposta: ' e@o.com ', not: '  ', kvkkOnay: true }, 'tr');
  assert.deepEqual(t, { ...fiyatIstegi(k), ad: 'Elif Yılmaz', telefon: '5321234567', eposta: 'e@o.com', kvkkOnay: true, dil: 'tr' });
  assert.ok(!('toplamKurus' in t) && !('kaporaKurus' in t));
  assert.deepEqual(rezervasyonIstegi(t, 'u-1', ''), { ...t, istekId: 'u-1', web: '' });
  // E-posta isteğe bağlı (PY, İş 002 R1): boşsa alan hiç gönderilmez.
  const tBos = rezervasyonTaslagi(k, { ad: 'Elif', telefon: '5321234567', eposta: '   ', not: '', kvkkOnay: true }, 'tr');
  assert.equal('eposta' in tBos, false);
  assert.equal(secimTamamMi(k), true);
  assert.equal(secimTamamMi({ ...k, cikis: '2027-02-14' }), false);
  assert.equal(secimTamamMi({ ...k, tipId: '' }), false);
  assert.equal(secimTamamMi({ ...p, paketId: '' }), false);
});

test('biçim: TL, kapora yüzdesi, Türkiye saatiyle son zaman, IBAN, WhatsApp mesajı', () => {
  assert.equal(tl(1080000, 'tr'), '10.800 ₺');
  assert.equal(tl(1080000, 'en'), '₺10,800');
  assert.equal(kaporaYuzdesi(324000, 1080000), 30);
  assert.equal(sonZaman('2026-12-02T20:59:00.000Z', 'tr'), '02.12.2026 23:59');
  assert.equal(sonZaman('2026-12-02T20:59:00.000Z', 'en'), '2 Dec 2026, 23:59');
  assert.equal(ibanBicim('TR000000000000000000000000'), 'TR00 0000 0000 0000 0000 0000 00');
  const m = whatsappMesaji({ kod: 'AY-7K2M', ad: 'Elif Yılmaz', tarih: '14.02.2027 – 17.02.2027', urun: 'Konaklama · Lüks çadır × 1' }, 'tr');
  assert.match(m, /AY-7K2M/); assert.match(m, /Elif Yılmaz/); assert.match(m, /14\.02\.2027/);
  const u = whatsappBaglantisi('90 536 579 43 98', m);
  assert.ok(u.startsWith('https://wa.me/905365794398?text='));
  assert.equal(decodeURIComponent(u.split('text=')[1]), m);
});

test('müsaitlik etiketi (konaklama): tarihlerin değdiği dönemlerin en kötüsü; dönem dışı gece "yok"', () => {
  const d = [
    { tipId: 'luks', ilkGece: '2027-01-04', sonGece: '2027-01-31', kisiBasiGecelikKurus: 1, musaitlik: 'musait' as const },
    { tipId: 'luks', ilkGece: '2027-02-01', sonGece: '2027-02-28', kisiBasiGecelikKurus: 1, musaitlik: 'az' as const },
  ];
  assert.equal(konaklamaMusaitligi(d, 'luks', '2027-01-10', '2027-01-12'), 'musait');
  assert.equal(konaklamaMusaitligi(d, 'luks', '2027-01-30', '2027-02-02'), 'az');
  assert.equal(konaklamaMusaitligi(d, 'luks', '2027-02-27', '2027-03-02'), 'yok');
  assert.equal(konaklamaMusaitligi(d, 'luks', '', ''), 'musait', 'tarih yok: en iyisi');
  assert.equal(konaklamaMusaitligi(d, 'normal', '2027-01-10', '2027-01-12'), null);
  assert.equal(geceSayisi('2027-02-14', '2027-02-17'), 3);
});

// ---------- site sınırları (PY: en çok 3 çadır, en çok 14 gece) ----------
test('site sınırı: 3 çadır ve 14 gece; sayaç sınırı 3; ön seçimde 3 üstü çadır yok sayılır', () => {
  assert.deepEqual(SITE_SINIRI, { cadir: 3, gece: 14 });
  assert.deepEqual(SINIR.cadirSayisi, [1, 3]);
  assert.equal(onSecimiOku(new URLSearchParams('cadir=3')).cadirSayisi, 3);
  assert.equal(onSecimiOku(new URLSearchParams('cadir=4')).cadirSayisi, undefined);
});

test('site sınırı: 14 gece sınırda, 15 gece aşar; ana sayfadan gelen uzun aralık KIRPILMAZ', () => {
  const k: Secim = { tur: 'konaklama', paketId: '', tipId: 'luks', giris: '2027-02-01', cikis: '2027-02-15', cadirSayisi: 1, yetiskin: 2, cocuk: 0 };
  assert.deepEqual(sinirDurumu(k, 4), { cadirSinirda: false, geceSinirda: true, geceAsti: false, kapasiteSinirDisi: false });
  const uzun = onSecimiOku(new URLSearchParams('giris=2027-02-01&cikis=2027-02-21'));
  assert.equal(uzun.cikis, '2027-02-21', 'kırpılmadı');
  assert.equal(sinirDurumu({ ...k, cikis: uzun.cikis! }).geceAsti, true);
  assert.equal(sinirDurumu({ ...k, cikis: '2027-02-10' }).geceSinirda, false);
  assert.equal(sinirDurumu({ ...k, tur: 'paket', cikis: '2027-03-30' }).geceAsti, false, 'paket tarihleri sabit: gece sınırı konaklamaya');
  assert.equal(sinirDurumu({ ...k, cadirSayisi: 3 }).cadirSinirda, true);
  assert.equal(sinirDurumu({ ...k, yetiskin: 13 }, 4).kapasiteSinirDisi, true, '13 kişi 3 lüks çadıra sığmaz');
  assert.equal(sinirDurumu({ ...k, yetiskin: 12 }, 4).kapasiteSinirDisi, false);
});

test('sınır metni TR/EN; uç noktanın gecersiz metni sınırı ve WhatsApp yolunu anlatır', () => {
  assert.equal(BUYUK_GRUP.tr, "Daha büyük gruplar ya da uzun konaklama için WhatsApp'tan yazın");
  assert.equal(BUYUK_GRUP.en, 'For larger groups or longer stays, message us on WhatsApp');
  assert.match(hataMetni('gecersiz', 'tr'), /en çok 3 çadır ve 14 gece.*WhatsApp/);
  assert.match(hataMetni('gecersiz', 'en'), /3 tents and 14 nights.*WhatsApp/);
});

test('yanıt -> hata kodu: gövdedeki hata; gövdesiz 415 -> gecersiz; diğerleri null (İş 009 belirsizliği)', () => {
  assert.equal(yanitHataKodu(409, { hata: 'yerYok' }), 'yerYok');
  assert.equal(yanitHataKodu(415, null), 'gecersiz');
  assert.equal(yanitHataKodu(415, { hata: 'gecersiz' }), 'gecersiz');
  assert.equal(hataMetni(yanitHataKodu(415, null), 'tr'), HATA_METNI.gecersiz.tr);
  assert.equal(yanitHataKodu(502, null), null);
  assert.equal(yanitHataKodu(200, { kod: 'AY-1' }), null);
});
