/**
 * 012-D2: rezervasyon sayfasının tarayıcı betiği (sade TS, bağımlılık yok). Saf kurallar mantik.ts'te.
 *
 * Uç noktalar: SITE_FONKSIYON_KOK + '/siteFiyat' ve '/siteRezervasyon'. Kök adres derleme anında gömülür
 * (astro.config.mjs -> vite.define __SITE_FONKSIYON_KOK__).
 */
import {
  AG_HATASI, FIYAT_AG_HATASI, SINIR, epostaGecerli, fiyatIstegi, geceSayisi, hataKoduMu, hataMetni, ibanBicim,
  istekKimligiOlustur, kapasite, kaporaYuzdesi, konaklamaAraligi, konaklamaMusaitligi, onSecimiOku, rezervasyonIstegi,
  rezervasyonTaslagi, secimTamamMi, sonZaman, tarihAraligiKisa, telefonHatasi, telefonMaskele, tl, whatsappBaglantisi,
  whatsappMesaji, sinirDurumu, yanitHataKodu, BUYUK_GRUP, SITE_SINIRI, type Dil, type KonaklamaDonemi, type Musaitlik, type Secim, type Tur,
} from './mantik';
import { METIN } from './metinler';

declare const __SITE_FONKSIYON_KOK__: string;

interface Tip { id: string; ad: string; enCokKisi: number; gorsel: string }
interface Paket {
  id: string; slug: string; ad: string; giris: string; cikis: string; geceSayisi: number;
  fiyatlar: { tipId: string; kisiBasiKurus: number }[]; musaitlik: Record<string, Musaitlik>;
}
interface Veri { dil: Dil; kok: string; whatsapp: string; tipler: Tip[]; paketler: Paket[]; konaklama: KonaklamaDonemi[] }

type FiyatDurumu =
  | { d: 'bos' }
  | { d: 'bekliyor' }
  | { d: 'uygun'; toplamKurus: number; kaporaKurus: number; geceSayisi: number }
  | { d: 'uygunDegil'; neden: string }
  | { d: 'hata' };

const BEKLEME_MS = 300;

export function baslat(): void {
  const veriEl = document.getElementById('rezVeri');
  const form = document.getElementById('rezForm') as HTMLFormElement | null;
  if (!veriEl || !form) return;
  const V = JSON.parse(veriEl.textContent || '{}') as Veri;
  const dil = V.dil;
  const M = METIN[dil];
  const KOK = String(typeof __SITE_FONKSIYON_KOK__ === 'string' ? __SITE_FONKSIYON_KOK__ : '').replace(/\/+$/, '');

  const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
  const el = {
    turlar: [...form.querySelectorAll<HTMLInputElement>('input[name="tur"]')],
    giris: $<HTMLInputElement>('rezGiris'),
    cikis: $<HTMLInputElement>('rezCikis'),
    paket: $<HTMLSelectElement>('rezPaket'),
    tipler: $('rezTipler'),
    yetiskin: $<HTMLInputElement>('rezYetiskin'),
    cocuk: $<HTMLInputElement>('rezCocuk'),
    cadir: $<HTMLInputElement>('rezCadir'),
    kapasite: $('rezKapasite'),
    ad: $<HTMLInputElement>('rezAd'),
    telefon: $<HTMLInputElement>('rezTelefon'),
    eposta: $<HTMLInputElement>('rezEposta'),
    not: $<HTMLTextAreaElement>('rezNot'),
    web: $<HTMLInputElement>('rezWeb'),
    kvkk: $<HTMLInputElement>('rezKvkk'),
    ozetDl: $('rezOzetDl'),
    dokum: $('rezDokum'),
    fiyatDurum: $('rezFiyatDurum'),
    toplam: $('rezToplam'),
    kapora: $('rezKapora'),
    kaporaEtiket: $('rezKaporaEtiket'),
    gonder: $<HTMLButtonElement>('rezGonder'),
    mesaj: $('rezMesaj'),
    onSecimNot: $('rezOnSecimNot'),
    sinirNot: $('rezSinirNot'),
    sonuc: $('rezSonuc'),
  };
  const hataEl = {
    tarih: $('rezTarihHata'), paket: $('rezPaketHata'), tip: $('rezTipHata'), ad: $('rezAdHata'),
    telefon: $('rezTelefonHata'), eposta: $('rezEpostaHata'), kvkk: $('rezKvkkHata'),
  };

  const bugun = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
  const gunEkle = (s: string, n: number) => new Date(Date.parse(s) + n * 864e5).toISOString().slice(0, 10);
  const tipBul = (id: string) => V.tipler.find((t) => t.id === id);
  const paketBul = (id: string) => V.paketler.find((p) => p.id === id);
  const kimlik = istekKimligiOlustur();

  // ---------------- durum ----------------
  const s: Secim = { tur: 'konaklama', paketId: '', tipId: '', giris: '', cikis: '', cadirSayisi: 1, yetiskin: 2, cocuk: 0 };
  let fiyat: FiyatDurumu = { d: 'bos' };
  let gonderiliyor = false;

  // ---------------- başlangıç: ön seçim ----------------
  const on = onSecimiOku(new URLSearchParams(location.search));
  const konaklamaVar = V.konaklama.length > 0;
  const paketVar = V.paketler.length > 0;
  const onPaket = (on.paketId && paketBul(on.paketId)) || (on.etkinlik && V.paketler.find((p) => p.slug === on.etkinlik)) || null;
  if ((on.paketId || on.etkinlik) && !onPaket) {
    el.onSecimNot.textContent = M.paketBulunamadi;
    el.onSecimNot.hidden = false;
  }
  s.tur = onPaket ? 'paket' : on.tur === 'paket' && paketVar ? 'paket' : konaklamaVar ? 'konaklama' : 'paket';
  s.paketId = (onPaket || V.paketler[0])?.id ?? '';
  if (on.giris) s.giris = on.giris;
  if (on.cikis) s.cikis = on.cikis;
  if (on.yetiskin !== undefined) s.yetiskin = on.yetiskin;
  if (on.cocuk !== undefined) s.cocuk = on.cocuk;
  if (on.cadirSayisi !== undefined) s.cadirSayisi = on.cadirSayisi;

  // Paket listesi
  for (const p of V.paketler) {
    const o = document.createElement('option');
    o.value = p.id;
    const tumuDolu = p.fiyatlar.length > 0 && p.fiyatlar.every((f) => p.musaitlik[f.tipId] === 'dolu');
    o.textContent = `${p.ad} · ${tarihAraligiKisa(p.giris, p.cikis, dil)} (${M.gece(p.geceSayisi)})${tumuDolu ? ` · ${M.musaitlik.dolu}` : ''}`;
    el.paket.append(o);
  }

  // Tarih alanlarının sınırları
  const aralik = konaklamaAraligi(V.konaklama, bugun);
  if (aralik) {
    el.giris.min = aralik.min;
    el.giris.max = gunEkle(aralik.max, -1);
    el.cikis.min = gunEkle(aralik.min, 1);
    el.cikis.max = aralik.max;
  }
  // PY: en çok 14 gece. Çıkışın üst sınırı girişe göre daralır; var olan değer KIRPILMAZ (ana sayfadan uzun aralık gelebilir).
  function cikisSiniri(): void {
    const ust = s.giris ? gunEkle(s.giris, SITE_SINIRI.gece) : '';
    const max = [aralik?.max, ust].filter(Boolean).sort()[0];
    if (max) el.cikis.max = max;
  }

  // ---------------- tip kartları ----------------
  interface TipSatiri { tip: Tip; durum: Musaitlik | 'yok'; fiyatKurus: number | null }
  function tipSatirlari(): TipSatiri[] {
    if (s.tur === 'paket') {
      const p = paketBul(s.paketId);
      if (!p) return [];
      return p.fiyatlar.map((f) => ({ tip: tipBul(f.tipId), durum: p.musaitlik[f.tipId] ?? 'musait', fiyatKurus: f.kisiBasiKurus }))
        .filter((x): x is TipSatiri => !!x.tip);
    }
    return V.tipler.flatMap((tip) => {
      const durum = konaklamaMusaitligi(V.konaklama, tip.id, s.giris, s.cikis);
      if (durum === null) return [];
      const donemler = V.konaklama.filter((k) => k.tipId === tip.id);
      const ilgili = donemler.find((k) => s.giris && k.ilkGece <= s.giris && s.giris <= k.sonGece) ?? donemler[0];
      return [{ tip, durum, fiyatKurus: ilgili?.kisiBasiGecelikKurus ?? null }];
    });
  }
  const secilebilir = (d: Musaitlik | 'yok') => d !== 'dolu' && d !== 'yok';

  function tipleriCiz(): void {
    const satirlar = tipSatirlari();
    const secili = satirlar.find((x) => x.tip.id === s.tipId);
    if (!secili || !secilebilir(secili.durum)) {
      const onTip = on.tipId ? satirlar.find((x) => x.tip.id === on.tipId && secilebilir(x.durum)) : undefined;
      s.tipId = (onTip ?? satirlar.find((x) => secilebilir(x.durum)))?.tip.id ?? '';
    }
    el.tipler.replaceChildren(...satirlar.map((x) => {
      const lab = document.createElement('label');
      const dolu = !secilebilir(x.durum);
      lab.className = 'rez-tip' + (dolu ? ' dolu' : '');
      lab.dataset.tip = x.tip.id;
      const inp = document.createElement('input');
      inp.type = 'radio';
      inp.name = 'tip';
      inp.value = x.tip.id;
      inp.disabled = dolu;
      inp.checked = x.tip.id === s.tipId;
      const etiketId = `rezTipEtiket-${x.tip.id}`;
      inp.setAttribute('aria-describedby', etiketId);
      const img = document.createElement('span');
      img.className = 'rez-tip-img';
      img.setAttribute('aria-hidden', 'true');
      img.style.setProperty('--img', `url('${new URL(x.tip.gorsel, document.baseURI).href}')`);
      const t = document.createElement('span');
      t.className = 'rez-tip-t';
      const b = document.createElement('b');
      b.textContent = x.tip.ad;
      const k = document.createElement('small');
      k.textContent = M.enCok(x.tip.enCokKisi);
      t.append(b, k);
      if (x.fiyatKurus !== null) {
        const f = document.createElement('small');
        f.textContent = s.tur === 'paket' ? M.kisiBasiPaket(tl(x.fiyatKurus, dil)) : M.kisiBasiGecelik(tl(x.fiyatKurus, dil));
        t.append(f);
      }
      const e = document.createElement('span');
      e.className = `rez-etiket rez-etiket--${x.durum}`;
      e.id = etiketId;
      e.textContent = M.musaitlik[x.durum];
      t.append(e);
      lab.append(inp, img, t);
      return lab;
    }));
  }

  // ---------------- form <-> durum ----------------
  const sinirla = (n: number, [en, ec]: readonly [number, number]) => Math.min(ec, Math.max(en, Number.isFinite(n) ? Math.round(n) : en));
  function formuDoldur(): void {
    for (const r of el.turlar) r.checked = r.value === s.tur;
    el.giris.value = s.giris;
    el.cikis.value = s.cikis;
    el.paket.value = s.paketId;
    el.yetiskin.value = String(s.yetiskin);
    el.cocuk.value = String(s.cocuk);
    el.cadir.value = String(s.cadirSayisi);
  }
  function formuOku(): void {
    s.tur = (el.turlar.find((r) => r.checked)?.value as Tur) || s.tur;
    s.giris = el.giris.value;
    s.cikis = el.cikis.value;
    s.paketId = el.paket.value;
    s.yetiskin = sinirla(Number(el.yetiskin.value), SINIR.yetiskin);
    s.cocuk = sinirla(Number(el.cocuk.value), SINIR.cocuk);
    s.cadirSayisi = sinirla(Number(el.cadir.value), SINIR.cadirSayisi);
  }
  function turuGoster(): void {
    for (const b of form!.querySelectorAll<HTMLElement>('[data-tur]')) b.hidden = b.dataset.tur !== s.tur;
  }

  // ---------------- özet ve kapasite ----------------
  function kapasiteDurumu() {
    const tip = tipBul(s.tipId);
    return tip ? { tip, k: kapasite(tip.enCokKisi, s.cadirSayisi, s.yetiskin, s.cocuk) } : null;
  }
  function kapasiteyiCiz(): void {
    const kd = kapasiteDurumu();
    el.kapasite.classList.toggle('uyari', !!kd?.k.asti);
    el.cadir.setAttribute('aria-invalid', kd?.k.asti ? 'true' : 'false');
    if (!kd) { el.kapasite.textContent = ''; return; }
    const tipAd = kd.tip.ad.toLocaleLowerCase(dil === 'tr' ? 'tr-TR' : 'en-GB');
    el.kapasite.textContent = kd.k.asti
      ? M.kapasiteAsti(kd.k.kisi, s.cadirSayisi, tipAd, kd.tip.enCokKisi, kd.k.gerekenCadir)
      : M.kapasiteTamam(s.cadirSayisi, tipAd, kd.k.sinir);
  }
  function sinirNotunuCiz(zorla = false): void {
    const sd = sinirDurumu(s, tipBul(s.tipId)?.enCokKisi ?? 0);
    el.sinirNot.hidden = !(zorla || sd.cadirSinirda || sd.geceSinirda || sd.kapasiteSinirDisi);
    el.cikis.setAttribute('aria-invalid', sd.geceAsti ? 'true' : 'false');
    if (sd.geceAsti) hataEl.tarih.textContent = M.hataUzun;
  }
  /** Fiyat/gönderim engelinin metni: 'uzun' sitenin kendi sınırı (14 gece), diğerleri uç nokta kodları. */
  const nedenMetni = (neden: string) => (neden === 'uzun' ? `${M.hataUzun} ${BUYUK_GRUP[dil]}.` : hataMetni(neden, dil));
  function satir(dl: HTMLElement, dt: string, dd: string): void {
    const a = document.createElement('dt'); a.textContent = dt;
    const b = document.createElement('dd'); b.textContent = dd;
    dl.append(a, b);
  }
  function tarihMetni(): string {
    if (s.tur === 'paket') {
      const p = paketBul(s.paketId);
      return p ? `${tarihAraligiKisa(p.giris, p.cikis, dil)} · ${M.gece(p.geceSayisi)}` : '—';
    }
    const n = geceSayisi(s.giris, s.cikis);
    return n >= 1 ? `${tarihAraligiKisa(s.giris, s.cikis, dil)} · ${M.gece(n)}` : '—';
  }
  function ozetiYaz(dl: HTMLElement): void {
    dl.replaceChildren();
    const tip = tipBul(s.tipId);
    const cadir = tip ? `${tip.ad} × ${s.cadirSayisi}` : '—';
    if (s.tur === 'paket') {
      satir(dl, M.paket, paketBul(s.paketId)?.ad ?? '—');
      satir(dl, M.tarih, tarihMetni());
      satir(dl, M.cadir, cadir);
    } else {
      satir(dl, M.konaklama, cadir);
      satir(dl, M.tarih, tarihMetni());
    }
    satir(dl, M.kisi, M.kisiOzet(s.yetiskin, s.cocuk));
  }
  function ozetiCiz(): void {
    ozetiYaz(el.ozetDl);
    const satirlar: string[] = [];
    if (s.tur === 'paket') {
      const p = paketBul(s.paketId);
      const f = p?.fiyatlar.find((x) => x.tipId === s.tipId);
      if (f) satirlar.push(M.yetiskinPaket(s.yetiskin, tl(f.kisiBasiKurus, dil)));
    } else {
      const n = geceSayisi(s.giris, s.cikis);
      if (n >= 1) satirlar.push(M.yetiskinGece(s.yetiskin, n));
    }
    if (s.cocuk) satirlar.push(M.cocukUcretsiz(s.cocuk));
    el.dokum.replaceChildren(...satirlar.flatMap((x, i) => (i ? [document.createElement('br'), document.createTextNode(x)] : [document.createTextNode(x)])));
    // Fiyat durumu
    el.fiyatDurum.classList.remove('uyari');
    if (fiyat.d === 'uygun') {
      el.toplam.textContent = tl(fiyat.toplamKurus, dil);
      el.kapora.textContent = tl(fiyat.kaporaKurus, dil);
      el.kaporaEtiket.textContent = M.kaporaYuzde(kaporaYuzdesi(fiyat.kaporaKurus, fiyat.toplamKurus));
      el.fiyatDurum.textContent = '';
    } else {
      el.toplam.textContent = '—';
      el.kapora.textContent = '—';
      el.kaporaEtiket.textContent = M.kapora;
      if (fiyat.d === 'bekliyor') el.fiyatDurum.textContent = M.fiyatBekleniyor;
      else if (fiyat.d === 'uygunDegil') { el.fiyatDurum.textContent = nedenMetni(fiyat.neden); el.fiyatDurum.classList.add('uyari'); }
      else if (fiyat.d === 'hata') { el.fiyatDurum.textContent = FIYAT_AG_HATASI[dil]; el.fiyatDurum.classList.add('uyari'); }
      else el.fiyatDurum.textContent = M.fiyatIcinSecin;
    }
    adimlariCiz(false);
  }
  function adimlariCiz(sonuc: boolean): void {
    const adim1Tamam = fiyat.d === 'uygun';
    const simdiki = sonuc ? 3 : adim1Tamam ? 2 : 1;
    for (const li of document.querySelectorAll<HTMLElement>('.rez-adimlar li')) {
      const n = Number(li.dataset.adim);
      li.classList.toggle('on', n <= simdiki);
      if (n === simdiki) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
    }
  }

  // ---------------- canlı fiyat (siteFiyat; 300 ms bekleme, tek istek) ----------------
  let fiyatZamanlayici: ReturnType<typeof setTimeout> | undefined;
  let fiyatKontrol: AbortController | null = null;
  let fiyatSira = 0;
  function fiyatiPlanla(): void {
    if (!KOK) return;
    clearTimeout(fiyatZamanlayici);
    fiyatKontrol?.abort();
    fiyatKontrol = null;
    const sira = ++fiyatSira;
    const kd = kapasiteDurumu();
    if (!secimTamamMi(s)) { fiyat = { d: 'bos' }; ozetiCiz(); return; }
    if (sinirDurumu(s).geceAsti) { fiyat = { d: 'uygunDegil', neden: 'uzun' }; ozetiCiz(); return; }
    if (kd?.k.asti) { fiyat = { d: 'uygunDegil', neden: 'kapasite' }; ozetiCiz(); return; }
    fiyat = { d: 'bekliyor' };
    ozetiCiz();
    fiyatZamanlayici = setTimeout(() => void fiyatiAl(sira), BEKLEME_MS);
  }
  async function fiyatiAl(sira: number): Promise<void> {
    const ctrl = new AbortController();
    fiyatKontrol = ctrl;
    try {
      const r = await fetch(`${KOK}/siteFiyat`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(fiyatIstegi(s)), signal: ctrl.signal, cache: 'no-store',
      });
      const j = await r.json().catch(() => null) as Record<string, unknown> | null;
      if (sira !== fiyatSira) return;
      if (r.ok && j && j.uygun === true && Number.isFinite(j.toplamKurus) && Number.isFinite(j.kaporaKurus)) {
        fiyat = { d: 'uygun', toplamKurus: Number(j.toplamKurus), kaporaKurus: Number(j.kaporaKurus), geceSayisi: Number(j.geceSayisi) || 0 };
      } else if (j && j.uygun === false) {
        fiyat = { d: 'uygunDegil', neden: String(j.neden ?? 'gecersiz') };
      } else if (r.status === 415) {
        fiyat = { d: 'uygunDegil', neden: 'gecersiz' };
      } else {
        fiyat = { d: 'hata' };
      }
    } catch (e) {
      if ((e as Error)?.name === 'AbortError' || sira !== fiyatSira) return;
      fiyat = { d: 'hata' };
    }
    ozetiCiz();
  }

  // ---------------- değişiklik akışı ----------------
  function degisti(yeniden: { tipler?: boolean } = {}): void {
    formuOku();
    if (s.tur === 'konaklama' && s.giris && el.cikis.value && el.cikis.value <= s.giris) {
      s.cikis = gunEkle(s.giris, 1);
      el.cikis.value = s.cikis;
    }
    if (s.giris) el.cikis.min = gunEkle(s.giris, 1);
    cikisSiniri();
    turuGoster();
    if (yeniden.tipler) tipleriCiz();
    for (const r of el.tipler.querySelectorAll<HTMLInputElement>('input[name="tip"]')) r.checked = r.value === s.tipId;
    kapasiteyiCiz();
    el.mesaj.textContent = '';
    for (const k of ['tarih', 'paket', 'tip'] as const) hataEl[k].textContent = '';
    sinirNotunuCiz();
    fiyatiPlanla();
  }

  for (const r of el.turlar) r.addEventListener('change', () => degisti({ tipler: true }));
  el.paket.addEventListener('change', () => degisti({ tipler: true }));
  for (const i of [el.giris, el.cikis]) i.addEventListener('change', () => degisti({ tipler: true }));
  el.tipler.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.name !== 'tip' || t.disabled) return;
    s.tipId = t.value;
    degisti();
  });
  for (const i of [el.yetiskin, el.cocuk, el.cadir]) {
    i.addEventListener('input', () => { if (i.value !== '') degisti(); });
    i.addEventListener('change', () => { formuOku(); formuDoldur(); degisti(); });
  }
  for (const b of form.querySelectorAll<HTMLButtonElement>('[data-sayac]')) {
    b.addEventListener('click', () => {
      const i = $<HTMLInputElement>(b.dataset.sayac!);
      const yeni = Number(i.value || 0) + Number(b.dataset.d);
      i.value = String(Math.min(Number(i.max), Math.max(Number(i.min), yeni)));
      degisti();
    });
  }

  // Adım 2 alanları
  el.telefon.addEventListener('input', () => {
    const m = telefonMaskele(el.telefon.value);
    if (m !== el.telefon.value) el.telefon.value = m;
    alanHatasi('telefon', '');
  });
  el.telefon.addEventListener('blur', () => {
    if (el.telefon.value) alanHatasi('telefon', telefonHatasi(el.telefon.value, dil) ?? '');
  });
  el.ad.addEventListener('input', () => alanHatasi('ad', ''));
  el.eposta.addEventListener('input', () => alanHatasi('eposta', ''));
  el.kvkk.addEventListener('change', () => alanHatasi('kvkk', ''));
  for (const i of [el.ad, el.telefon, el.eposta, el.not, el.kvkk]) i.addEventListener('input', () => { el.mesaj.textContent = ''; });

  function alanHatasi(alan: keyof typeof hataEl, metin: string): void {
    hataEl[alan].textContent = metin;
    const giris: Record<string, HTMLElement | null> = {
      ad: el.ad, telefon: el.telefon, eposta: el.eposta, kvkk: el.kvkk, tarih: el.giris, paket: el.paket, tip: null,
    };
    const g = giris[alan];
    if (g) g.setAttribute('aria-invalid', metin ? 'true' : 'false');
    if (alan === 'kvkk') $('rezKvkkSatir').classList.toggle('invalid', !!metin);
    if (alan === 'tarih') el.cikis.setAttribute('aria-invalid', metin ? 'true' : 'false');
  }

  // ---------------- gönderim (siteRezervasyon) ----------------
  function dogrula(): HTMLElement | null {
    let ilk: HTMLElement | null = null;
    const hata = (alan: keyof typeof hataEl, metin: string, odak: HTMLElement) => { alanHatasi(alan, metin); ilk ??= odak; };
    if (s.tur === 'konaklama' && geceSayisi(s.giris, s.cikis) < 1) hata('tarih', M.hataTarih, el.giris);
    if (sinirDurumu(s).geceAsti) hata('tarih', M.hataUzun, el.cikis);
    if (s.tur === 'paket' && !paketBul(s.paketId)) hata('paket', M.hataPaket, el.paket);
    if (!s.tipId) hata('tip', M.tipSecin, el.tipler.querySelector('input:not(:disabled)') ?? el.tipler);
    if (kapasiteDurumu()?.k.asti) ilk ??= el.cadir;
    if (el.ad.value.trim().length < 2) hata('ad', M.hataAd, el.ad);
    const th = telefonHatasi(el.telefon.value, dil);
    if (th) hata('telefon', th, el.telefon);
    // E-posta isteğe bağlı (PY, İş 002 R1); yazıldıysa biçimi denetlenir.
    if (el.eposta.value.trim() && !epostaGecerli(el.eposta.value)) hata('eposta', M.hataEposta, el.eposta);
    if (!el.kvkk.checked) hata('kvkk', M.hataKvkk, el.kvkk);
    return ilk;
  }

  function gonderimDurumu(on: boolean): void {
    gonderiliyor = on;
    el.gonder.disabled = on;
    el.gonder.textContent = on ? M.gonderiliyor : M.gonder;
    form!.setAttribute('aria-busy', on ? 'true' : 'false');
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (gonderiliyor) return;
    formuOku();
    el.mesaj.textContent = '';
    const ilk = dogrula();
    if (ilk) {
      el.mesaj.textContent = M.hataForm;
      ilk.focus();
      return;
    }
    if (fiyat.d === 'bekliyor') { el.mesaj.textContent = M.fiyatBekleyin; return; }
    if (fiyat.d === 'uygunDegil') { el.mesaj.textContent = nedenMetni(fiyat.neden); return; }
    const taslak = rezervasyonTaslagi(s, { ad: el.ad.value, telefon: el.telefon.value, eposta: el.eposta.value, not: el.not.value, kvkkOnay: el.kvkk.checked }, dil);
    const istekId = kimlik.al(taslak);
    gonderimDurumu(true);
    let r: Response;
    let j: Record<string, unknown> | null = null;
    try {
      r = await fetch(`${KOK}/siteRezervasyon`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(rezervasyonIstegi(taslak, istekId, el.web.value)), cache: 'no-store',
      });
      j = await r.json().catch(() => null) as Record<string, unknown> | null;
    } catch {
      gonderimDurumu(false);
      el.mesaj.textContent = AG_HATASI[dil];
      return;
    }
    gonderimDurumu(false);
    if (j && typeof j.kod === 'string' && j.kod) {
      kimlik.yenile();
      sonucuGoster(j);
      return;
    }
    const kod = yanitHataKodu(r.status, j);
    if (kod !== null) {
      el.mesaj.textContent = hataMetni(kod, dil, (j?.mesaj ?? null) as { tr?: string; en?: string } | null);
      if (kod === 'gecersiz') sinirNotunuCiz(true); // sınır aşımı da 'gecersiz' döner: WhatsApp bağlantısı görünsün
      if (hataKoduMu(kod) && ['yerYok', 'kapasite', 'kapali'].includes(kod)) fiyatiPlanla();
      return;
    }
    // Gövdesiz / bozuk yanıt (ör. ağ geçidi hatası): sonuç bilinmiyor; İş 009 metni.
    el.mesaj.textContent = AG_HATASI[dil];
  });

  // ---------------- adım 3: sonuç ----------------
  function sonucuGoster(j: Record<string, unknown>): void {
    const kod = String(j.kod);
    const toplam = Number(j.toplamKurus) || 0;
    const kapora = Number(j.kaporaKurus) || 0;
    const ad = el.ad.value.trim().replace(/\s+/g, ' ');
    $('rezKod').textContent = kod;
    $('rezSKapora').textContent = tl(kapora, dil);
    $('rezSAlici').textContent = String(j.hesapAdi ?? '');
    $('rezSIban').textContent = ibanBicim(String(j.iban ?? ''));
    $('rezSAciklama').textContent = kod;
    $('rezSSon').textContent = sonZaman(String(j.kaporaSonZaman ?? ''), dil);
    ozetiYaz($('rezSOzetDl'));
    $('rezSToplam').textContent = tl(toplam, dil);
    $('rezSKapora2').textContent = tl(kapora, dil);
    $('rezSKaporaEtiket').textContent = M.kaporaYuzde(kaporaYuzdesi(kapora, toplam));
    const tip = tipBul(s.tipId);
    const urun = s.tur === 'paket'
      ? `${paketBul(s.paketId)?.ad ?? ''} · ${tip?.ad ?? ''} × ${s.cadirSayisi}`
      : `${M.konaklama} · ${tip?.ad ?? ''} × ${s.cadirSayisi}`;
    const p = paketBul(s.paketId);
    const tarih = s.tur === 'paket' && p ? tarihAraligiKisa(p.giris, p.cikis, dil) : tarihAraligiKisa(s.giris, s.cikis, dil);
    const numara = String(j.whatsapp || V.whatsapp);
    ($('rezWa') as HTMLAnchorElement).href = whatsappBaglantisi(numara, whatsappMesaji({ kod, ad, tarih, urun }, dil));
    form!.hidden = true;
    el.sonuc.hidden = false;
    adimlariCiz(true);
    document.getElementById('rez')?.scrollIntoView({ block: 'start' });
    $('rezSonucBaslik').focus({ preventScroll: true });
    document.dispatchEvent(new CustomEvent('site:lead', { detail: { form: 'rezervasyon' } }));
  }
  $('rezYazdir').addEventListener('click', () => window.print());

  // ---------------- ilk çizim ----------------
  formuDoldur();
  turuGoster();
  tipleriCiz();
  for (const r of el.tipler.querySelectorAll<HTMLInputElement>('input[name="tip"]')) r.checked = r.value === s.tipId;
  kapasiteyiCiz();
  cikisSiniri();
  sinirNotunuCiz();
  fiyatiPlanla();
  if (!KOK) {
    // Derlemede SITE_FONKSIYON_KOK verilmemiş: form çalışamaz, iletişime yönlendir.
    el.gonder.disabled = true;
    el.fiyatDurum.textContent = `${METIN[dil].kapaliBaslik}. ${METIN[dil].kapaliMetin}`;
  }
}
