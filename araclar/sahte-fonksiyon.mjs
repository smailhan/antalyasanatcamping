#!/usr/bin/env node
/**
 * 012-D2: uygulamanın herkese açık uç noktalarının SAHTESİ (yerel geliştirme ve akış testleri için).
 * Sözleşme: İş 012 "Veri sözleşmesi: siteVerisi" ve "012-D sözleşmesi: sitede rezervasyon".
 * Gerçek sunucu tarafını başka bir iş yazar; burası yalnız sözleşmenin biçimini ve senaryolarını taklit eder.
 *
 * Kullanım:  node araclar/sahte-fonksiyon.mjs [port]        (varsayılan 24323, yalnız 127.0.0.1)
 *   Site derlemesi:  SITE_FONKSIYON_KOK=http://127.0.0.1:24323  SITE_VERI_URL=http://127.0.0.1:24323/siteVerisi
 *
 * Uç noktalar
 *   GET  /siteVerisi                 test-veri/siteVerisi.json + rezervasyon denemesi için eklemeler (aşağıda)
 *        ?yilbasiYok=1               Yılbaşı etkinliği çıkarılmış veri (012-C devri a: "yakında" sayfası)
 *        ?bos=1                      etkinlik ve konaklama yok
 *        ?zararli=1                  ad/özet/tip adlarına "</script><script>alert(1)</script>" ve '" onfocus="alert(2)' eklenir (B-1 XSS denemesi)
 *        ?hata=1                     HTTP 500 (veri alınamadı)
 *   POST /siteFiyat                  { uygun:true, toplamKurus, kaporaKurus, geceSayisi } | { uygun:false, neden }
 *   POST /siteRezervasyon            { kod, toplamKurus, kaporaKurus, kaporaSonZaman, iban, hesapAdi, whatsapp } | { hata, mesaj }
 *   OPTIONS (ikisi)                  CORS ön uçuşu (izin listesi: 127.0.0.1/localhost:24321)
 *   GET  /_kayitlar                  alınan POST gövdeleri ve verilen kodlar (testler için)
 *   POST /_sifirla                   kayıtları ve istek kimliği belleğini temizler
 *
 * Senaryo seçimi (sorgu parametresi, POST uçlarında):
 *   ?senaryo=basari (varsayılan) | yerYok | kapasite | kapali | gecersiz | sinir | sunucu
 *           | ag            -> işlem yapılmadan bağlantı koparılır (yanıt yok)
 *           | kayitSonraAg  -> rezervasyon KAYDEDİLİR, sonra bağlantı koparılır (rezervasyon oluşmuş ama yanıt gelmemiş)
 *           | 415           -> HTTP 415, gövdesiz (JSON olmayan istek de 415 alır)
 * Sınır (PY): en çok 3 çadır ve 14 gece; aşılırsa siteFiyat { uygun:false, neden:'gecersiz' }, siteRezervasyon { hata:'gecersiz' }.
 *   ?gecikme=<ms>           -> yanıt bu kadar geciktirilir (ağ gecikmesi)
 * İstek kimliği (İş 009): aynı istekId ile gelen tekrar aynı yanıtı (aynı kodu) döner; senaryodan bağımsız.
 * Tuzak alanı: `web` doluysa sessizce 200 ve sahte bir kod döner, kayıt yazılmaz.
 */
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';

const KOK = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.argv[2] || 24323);
const IZINLI = new Set(['http://127.0.0.1:24321', 'http://localhost:24321']);
const KAPORA_ORANI = 0.3;
const KAPORA_GUN = 3;
/** PY kararı (012-D2): tek rezervasyonda en çok 3 çadır, en çok 14 gece (uç noktalar da uygular). */
const EN_COK_CADIR = 3;
const EN_COK_GECE = 14;
const IBAN = 'TR000000000000000000000000';
const HESAP_ADI = 'Ay Işığım Camping';
const WHATSAPP = '905365794398';

const MESAJ = {
  // PY (012-D2): sınır aşımı da 'gecersiz' döner; metin bu anlamda.
  gecersiz: { tr: 'Bilgiler geçersiz. Siteden en çok 3 çadır ve 14 gece seçilebilir; daha büyük gruplar ya da uzun konaklama için WhatsApp\'tan yazın.', en: 'Invalid details. Online bookings are limited to 3 tents and 14 nights; for larger groups or longer stays, message us on WhatsApp.' },
  yerYok: { tr: 'Bu seçim için yer kalmadı.', en: 'No availability for this selection.' },
  kapasite: { tr: 'Kişi sayısı çadır kapasitesini aşıyor.', en: 'Too many guests for the selected tents.' },
  kapali: { tr: 'Bu seçim satışa kapalı.', en: 'This selection is not on sale.' },
  sinir: { tr: 'Günlük rezervasyon sınırı aşıldı.', en: 'Daily booking limit reached.' },
  sunucu: { tr: 'Sunucu hatası.', en: 'Server error.' },
};

/** Örnek veri + rezervasyon denemeleri için: konaklamada "kendi" tipi DOLU, Sanat Haftası'nda "normal" DOLU. */
function veri(q) {
  const v = JSON.parse(readFileSync(resolve(KOK, 'test-veri/siteVerisi.json'), 'utf8'));
  v.uretim = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  v.konaklama.push({ tipId: 'kendi', ilkGece: '2027-01-04', sonGece: '2027-04-18', kisiBasiGecelikKurus: 50000, musaitlik: 'dolu' });
  const sanat = v.etkinlikler.find((e) => e.slug.startsWith('sanat-haftasi'));
  if (sanat) sanat.musaitlik.normal = 'dolu';
  if (q.get('yilbasiYok')) v.etkinlikler = v.etkinlikler.filter((e) => !e.slug.startsWith('yilbasi'));
  if (q.get('bos')) { v.etkinlikler = []; v.konaklama = []; }
  if (q.get('zararli')) {
    // B-1 uçtan uca denemesi: veriden gelen metinle </script> kapatma girişimi.
    const z = '</script><script>alert(1)</script>" onfocus="alert(2)';
    for (const e of v.etkinlikler) for (const m of [e.tr, e.en]) if (m) { m.ad += ' ' + z; m.ozet += ' ' + z; }
    for (const t of v.tipler) { t.ad.tr += ' ' + z; t.ad.en += ' ' + z; }
  }
  return v;
}

// ---------- hesap (İş 002 R2, R7 taklidi) ----------
const gunEkle = (s, n) => new Date(Date.parse(s) + n * 864e5).toISOString().slice(0, 10);
const TARIH = /^\d{4}-\d{2}-\d{2}$/;
const tamsayi = (x, en) => Number.isInteger(x) && x >= en;

function fiyatHesapla(b) {
  const v = veri(new URLSearchParams());
  if (!b || (b.tur !== 'konaklama' && b.tur !== 'paket') || typeof b.tipId !== 'string') return { uygun: false, neden: 'gecersiz' };
  if (!tamsayi(b.cadirSayisi, 1) || !tamsayi(b.yetiskin, 1) || !tamsayi(b.cocuk, 0)) return { uygun: false, neden: 'gecersiz' };
  if (b.cadirSayisi > EN_COK_CADIR) return { uygun: false, neden: 'gecersiz' };
  if (b.tur === 'konaklama' && TARIH.test(b.giris ?? '') && TARIH.test(b.cikis ?? '') && (Date.parse(b.cikis) - Date.parse(b.giris)) / 864e5 > EN_COK_GECE) return { uygun: false, neden: 'gecersiz' };
  const tip = v.tipler.find((t) => t.id === b.tipId);
  if (!tip) return { uygun: false, neden: 'gecersiz' };
  if (b.yetiskin + b.cocuk > tip.enCokKisi * b.cadirSayisi) return { uygun: false, neden: 'kapasite' };
  let toplam = 0, gece = 0;
  if (b.tur === 'paket') {
    const p = v.etkinlikler.find((e) => e.id === b.paketId);
    if (!p) return { uygun: false, neden: 'gecersiz' };
    const f = p.fiyatlar.find((x) => x.tipId === b.tipId);
    if (!f) return { uygun: false, neden: 'kapali' };
    if (p.musaitlik[b.tipId] === 'dolu') return { uygun: false, neden: 'yerYok' };
    toplam = f.kisiBasiKurus * b.yetiskin;
    gece = p.geceSayisi;
  } else {
    if (!TARIH.test(b.giris ?? '') || !TARIH.test(b.cikis ?? '') || b.cikis <= b.giris) return { uygun: false, neden: 'gecersiz' };
    for (let g = b.giris; g < b.cikis; g = gunEkle(g, 1)) {
      const d = v.konaklama.find((k) => k.tipId === b.tipId && k.ilkGece <= g && g <= k.sonGece);
      if (!d) return { uygun: false, neden: 'kapali' };
      if (d.musaitlik === 'dolu') return { uygun: false, neden: 'yerYok' };
      toplam += d.kisiBasiGecelikKurus * b.yetiskin;
      gece++;
    }
  }
  return { uygun: true, toplamKurus: toplam, kaporaKurus: Math.round((toplam * KAPORA_ORANI) / 100) * 100, geceSayisi: gece };
}

// ---------- durum ----------
const kayitlar = []; // { zaman, uc, senaryo, govde, yanit }
const istekBellegi = new Map(); // istekId -> yanıt
const kodUret = () => 'AY-' + randomBytes(3).toString('hex').toUpperCase().slice(0, 4);
function kaporaSonZaman() {
  // Bugünden KAPORA_GUN gün sonra 23:59 Türkiye saati (UTC+3).
  const g = new Date(Date.now() + 3 * 36e5 + KAPORA_GUN * 864e5).toISOString().slice(0, 10);
  return new Date(`${g}T23:59:00+03:00`).toISOString();
}

function rezervasyon(b, senaryo) {
  if (b && typeof b.web === 'string' && b.web !== '') {
    return { durum: 200, govde: { kod: kodUret(), toplamKurus: 0, kaporaKurus: 0, kaporaSonZaman: kaporaSonZaman(), iban: IBAN, hesapAdi: HESAP_ADI, whatsapp: WHATSAPP }, tuzak: true };
  }
  const hata = (kod, durum = 400) => ({ durum, govde: { hata: kod, mesaj: MESAJ[kod] } });
  if (['yerYok', 'kapasite', 'kapali', 'gecersiz'].includes(senaryo)) return hata(senaryo, 409);
  if (senaryo === 'sinir') return hata('sinir', 429);
  if (senaryo === 'sunucu') return hata('sunucu', 500);
  if (!b || typeof b.istekId !== 'string' || !b.istekId || b.kvkkOnay !== true || typeof b.ad !== 'string' || b.ad.trim().length < 2
    || typeof b.telefon !== 'string' || !/^(5\d{9}|\+[1-9]\d{7,14})$/.test(b.telefon)
    // E-posta isteğe bağlı (İş 002 R1): yoksa ya da boşsa geçer; yazıldıysa biçimi denetlenir.
    || (b.eposta !== undefined && (typeof b.eposta !== 'string' || (b.eposta !== '' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(b.eposta))))
    || (b.dil !== 'tr' && b.dil !== 'en')) return hata('gecersiz');
  const f = fiyatHesapla(b);
  if (!f.uygun) return hata(f.neden, f.neden === 'gecersiz' ? 400 : 409);
  return {
    durum: 200,
    govde: { kod: kodUret(), toplamKurus: f.toplamKurus, kaporaKurus: f.kaporaKurus, kaporaSonZaman: kaporaSonZaman(), iban: IBAN, hesapAdi: HESAP_ADI, whatsapp: WHATSAPP },
  };
}

// ---------- HTTP ----------
function cors(req) {
  const o = req.headers.origin;
  return o && IZINLI.has(o)
    ? { 'access-control-allow-origin': o, vary: 'Origin', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type, x-firebase-appcheck', 'access-control-max-age': '600' }
    : { vary: 'Origin' };
}
const gonder = (res, durum, govde, ek = {}) => {
  const b = Buffer.from(JSON.stringify(govde));
  res.writeHead(durum, { 'content-type': 'application/json; charset=utf-8', 'content-length': b.length, ...ek });
  res.end(b);
};
const govdeOku = (req) => new Promise((ok) => {
  let s = '';
  req.setEncoding('utf8');
  req.on('data', (c) => { s += c; if (s.length > 1e5) req.destroy(); });
  req.on('end', () => { try { ok(JSON.parse(s)); } catch { ok(null); } });
});
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  const yol = url.pathname;
  const q = url.searchParams;
  const c = cors(req);
  try {
    if (req.method === 'GET' && yol === '/siteVerisi') {
      if (q.get('hata')) return gonder(res, 500, { hata: 'sunucu' });
      return gonder(res, 200, veri(q), { 'cache-control': 'public, max-age=60, s-maxage=300', ...c });
    }
    if (req.method === 'GET' && yol === '/_kayitlar') return gonder(res, 200, kayitlar);
    if (req.method === 'POST' && yol === '/_sifirla') { kayitlar.length = 0; istekBellegi.clear(); return gonder(res, 200, { tamam: true }); }
    if (yol !== '/siteFiyat' && yol !== '/siteRezervasyon') return gonder(res, 404, { hata: 'yok' });
    if (req.method === 'OPTIONS') { res.writeHead(204, c); return res.end(); }
    if (req.method !== 'POST') return gonder(res, 405, { hata: 'gecersiz' }, c);
    // JSON olmayan gövde: 415 (gövdesiz; site metni 'gecersiz' olarak eşler). ?senaryo=415 ile de seçilir.
    if (!/^application\/json/i.test(req.headers['content-type'] || '') || q.get('senaryo') === '415') {
      req.resume(); res.writeHead(415, { 'cache-control': 'no-store', ...c }); return res.end();
    }
    const govde = await govdeOku(req);
    const senaryo = q.get('senaryo') || 'basari';
    const gecikme = Math.min(30000, Number(q.get('gecikme')) || 0);
    if (gecikme) await bekle(gecikme);
    const kayit = { zaman: new Date().toISOString(), uc: yol.slice(1), senaryo, govde, yanit: null };
    kayitlar.push(kayit);
    if (senaryo === 'ag') { req.socket.destroy(); return; }
    const ek = { 'cache-control': 'no-store', ...c };
    if (yol === '/siteFiyat') {
      const y = ['yerYok', 'kapasite', 'kapali', 'gecersiz'].includes(senaryo) ? { uygun: false, neden: senaryo } : fiyatHesapla(govde);
      kayit.yanit = y;
      return gonder(res, 200, y, ek);
    }
    // siteRezervasyon: İş 009 — aynı istekId aynı yanıtı döner.
    const id = govde && typeof govde.istekId === 'string' ? govde.istekId : '';
    if (id && istekBellegi.has(id)) {
      const y = istekBellegi.get(id);
      kayit.yanit = { ...y.govde, _tekrar: true };
      if (senaryo === 'kayitSonraAg') { req.socket.destroy(); return; }
      return gonder(res, y.durum, y.govde, ek);
    }
    const y = rezervasyon(govde, senaryo === 'kayitSonraAg' ? 'basari' : senaryo);
    kayit.yanit = y.govde;
    if (y.durum === 200 && !y.tuzak && id) istekBellegi.set(id, y);
    if (senaryo === 'kayitSonraAg') { req.socket.destroy(); return; }
    return gonder(res, y.durum, y.govde, ek);
  } catch (e) {
    console.error(e);
    return gonder(res, 500, { hata: 'sunucu', mesaj: MESAJ.sunucu }, c);
  }
}).listen(PORT, '127.0.0.1', () => console.log(`sahte-fonksiyon: http://127.0.0.1:${PORT}/  (siteVerisi, siteFiyat, siteRezervasyon)`));
