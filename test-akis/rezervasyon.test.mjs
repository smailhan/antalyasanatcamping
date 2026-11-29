/**
 * 012-D2 akış testleri (Playwright + node:test), sahte sunucuya karşı.
 *
 * Önce:
 *   node araclar/sahte-fonksiyon.mjs 24323
 *   SITE_FONKSIYON_KOK=http://127.0.0.1:24323 pnpm build
 *   SITE_VERI_URL=http://127.0.0.1:24323/siteVerisi node araclar/vercel-yerel.mjs 24321
 * Koşum: pnpm test:akis     (SITE=http://127.0.0.1:24321  SAHTE=http://127.0.0.1:24323 ile değiştirilebilir)
 *
 * Sahte veride: konaklamada "kendi" tipi DOLU; Sanat Haftası'nda "normal" DOLU; Yılbaşı TR+EN, Sanat Haftası yalnız TR.
 */
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const SITE = process.env.SITE || 'http://127.0.0.1:24321';
const SAHTE = process.env.SAHTE || 'http://127.0.0.1:24323';
const AG_TR = 'Sunucudan yanıt alınamadı; rezervasyonunuz oluşmuş olabilir. Aynı formu değiştirmeden yeniden gönderebilirsiniz — çift kayıt oluşmaz.';
const YERYOK_TR = 'Seçtiğiniz tarihlerde bu çadır tipinde yeterli yer kalmadı. Başka bir tip ya da tarih deneyin.';

let tarayici;
before(async () => { tarayici = await chromium.launch(); });
after(async () => { await tarayici?.close(); });
beforeEach(async () => { await fetch(`${SAHTE}/_sifirla`, { method: 'POST' }); });

/** Yeni sayfa: dış servisler susturulur; konsol hataları ve sahte sunucuya giden istekler toplanır. */
async function sayfaAc(genislik = 1440) {
  const ctx = await tarayici.newContext({ viewport: { width: genislik, height: 900 }, locale: 'tr-TR', timezoneId: 'Europe/Istanbul' });
  await ctx.addInitScript(() => { try { localStorage.setItem('cookie-consent', 'denied'); } catch {} });
  await ctx.route(/googletagmanager\.com|google-analytics\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  await ctx.route(/api\.open-meteo\.com/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"current":{"temperature_2m":18}}' }));
  const page = await ctx.newPage();
  const hatalar = [];
  page.on('console', (m) => { if (m.type() === 'error') hatalar.push(m.text()); });
  page.on('pageerror', (e) => hatalar.push('pageerror: ' + e.message));
  const istekler = [];
  page.on('request', (r) => {
    if (r.url().startsWith(SAHTE) && r.method() === 'POST') istekler.push({ uc: new URL(r.url()).pathname.slice(1), govde: JSON.parse(r.postData() || 'null') });
  });
  return { ctx, page, hatalar, istekler, fiyatlar: () => istekler.filter((x) => x.uc === 'siteFiyat'), rezler: () => istekler.filter((x) => x.uc === 'siteRezervasyon') };
}

/** Sahte sunucuya giden rezervasyon isteğine senaryo parametresi ekler (sorgu parametresiyle senaryo seçimi). */
async function senaryo(page, ad, kez = 1) {
  let kalan = kez;
  const desen = `${SAHTE}/siteRezervasyon`;
  await page.route(desen, async (r) => {
    if (r.request().method() === 'POST' && kalan > 0) { kalan--; return r.continue({ url: `${desen}?senaryo=${ad}` }); }
    return r.continue();
  });
}

const fiyatHazir = (page) => page.waitForFunction(() => /\d/.test(document.getElementById('rezToplam')?.textContent || ''));

async function bilgileriDoldur(page, { ad = 'Elif Yılmaz', tel = '0532 123 45 67', eposta = 'elif@ornek.com', kvkk = true } = {}) {
  await page.fill('#rezAd', ad);
  await page.fill('#rezTelefon', tel);
  await page.fill('#rezEposta', eposta);
  if (kvkk) await page.check('#rezKvkk');
}

const metin = (page, sec) => page.locator(sec).innerText();

test('paket akışı: etkinlik sayfasından paket seçili gelir; adım 1 -> 2 -> 3; kod, IBAN ve WhatsApp bağlantısı', async () => {
  const { ctx, page, hatalar, rezler } = await sayfaAc();
  await page.goto(`${SITE}/etkinlik/sanat-haftasi-2027`);
  const bag = page.getByRole('link', { name: 'Bilgi & Rezervasyon' });
  assert.match(await bag.getAttribute('href'), /^\.\.\/rezervasyon\.html\?paket=ornek-sanat-haftasi-2027$/);
  assert.equal(await page.getByRole('link', { name: 'Bize Ulaşın' }).getAttribute('href'), '../iletisim.html', '"Bize Ulaşın" iletişimde kalır');
  await bag.click();
  await page.waitForURL(/rezervasyon\.html\?paket=/);
  // Adım 1: paket seçili
  assert.equal(await page.locator('input[name="tur"][value="paket"]').isChecked(), true);
  assert.equal(await page.locator('#rezPaket').inputValue(), 'ornek-sanat-haftasi-2027');
  assert.equal(await page.locator('[data-tur="paket"]').isVisible(), true);
  assert.equal(await page.locator('[data-tur="konaklama"]').isVisible(), false);
  await page.locator('.rez-tip[data-tip="luks"]').click();
  await fiyatHazir(page);
  assert.equal(await metin(page, '#rezToplam'), '24.000 ₺'); // 12.000 ₺ x 2 yetişkin
  assert.equal(await metin(page, '#rezKapora'), '7.200 ₺');
  assert.equal(await metin(page, '#rezKaporaEtiket'), 'Şimdi ödenecek kapora (%30)');
  assert.equal(await page.locator('.rez-adimlar li[data-adim="2"]').getAttribute('aria-current'), 'step', 'adım 1 tamam -> adım 2');
  // Adım 2
  await bilgileriDoldur(page);
  assert.equal(await page.locator('#rezTelefon').inputValue(), '5321234567', 'telefon maskesi');
  await page.getByRole('button', { name: 'Rezervasyonu oluştur' }).click();
  // Adım 3
  await page.locator('#rezSonuc').waitFor({ state: 'visible' });
  const kod = await metin(page, '#rezKod');
  assert.match(kod, /^AY-[0-9A-F]{4}$/);
  assert.equal(await metin(page, '#rezSIban'), 'TR00 0000 0000 0000 0000 0000 00');
  assert.equal(await metin(page, '#rezSAciklama'), kod);
  assert.equal(await metin(page, '#rezSAlici'), 'Ay Işığım Camping');
  assert.equal(await metin(page, '#rezSKapora'), '7.200 ₺');
  assert.match(await metin(page, '#rezSSon'), /^\d{2}\.\d{2}\.\d{4} 23:59$/);
  assert.match(await metin(page, '.rez-uyari'), /Kapora bu sürede ulaşmazsa rezervasyon düşer\./);
  const wa = page.getByRole('link', { name: 'WhatsApp ile bize gönderin' });
  assert.equal(await wa.isVisible(), true);
  const href = await wa.getAttribute('href');
  assert.ok(href.startsWith('https://wa.me/905365794398?text='));
  const mesaj = decodeURIComponent(href.split('text=')[1]);
  assert.match(mesaj, new RegExp(kod)); assert.match(mesaj, /Elif Yılmaz/); assert.match(mesaj, /19\.04\.2027 – 25\.04\.2027/);
  assert.equal(await page.getByRole('button', { name: 'Yazdır' }).isVisible(), true);
  assert.match(await page.locator('#rezSonuc').innerText(), /Bu sayfayı kaydedin ya da yazdırın/);
  assert.equal(await page.locator('#rezForm').isVisible(), false);
  assert.equal(await page.locator('.rez-adimlar li[data-adim="3"]').getAttribute('aria-current'), 'step');
  // İstek: sözleşme alanları, UUID istekId, boş tuzak alanı, tutar yok
  const g = rezler()[0].govde;
  assert.deepEqual(Object.keys(g).sort(), ['ad', 'cadirSayisi', 'cocuk', 'dil', 'eposta', 'istekId', 'kvkkOnay', 'paketId', 'telefon', 'tipId', 'tur', 'web', 'yetiskin'].sort());
  assert.match(g.istekId, /^[0-9a-f-]{36}$/);
  assert.equal(g.web, '');
  assert.equal(g.telefon, '5321234567');
  assert.deepEqual(hatalar, []);
  await ctx.close();
});

test('konaklama akışı: ana sayfa #booking formu tarihleri taşır; fiyat canlı; rezervasyon oluşur', async () => {
  const { ctx, page, hatalar } = await sayfaAc();
  await page.goto(`${SITE}/`);
  await page.fill('#checkin', '2027-02-14');
  await page.fill('#checkout', '2027-02-17');
  await page.selectOption('#guests', { label: '2 Yetişkin + 1 Çocuk' });
  await page.locator('#booking button[type="submit"]').click();
  await page.waitForURL(/rezervasyon\.html\?/);
  const u = new URL(page.url());
  assert.equal(u.searchParams.get('giris'), '2027-02-14');
  assert.equal(u.searchParams.get('cikis'), '2027-02-17');
  assert.equal(await page.locator('input[name="tur"][value="konaklama"]').isChecked(), true);
  assert.equal(await page.locator('#rezGiris').inputValue(), '2027-02-14');
  assert.equal(await page.locator('#rezCikis').inputValue(), '2027-02-17');
  assert.equal(await page.locator('#rezYetiskin').inputValue(), '2');
  assert.equal(await page.locator('#rezCocuk').inputValue(), '1');
  await fiyatHazir(page); // ilk uygun tip (Lüks) önseçili
  assert.equal(await page.locator('.rez-tip[data-tip="luks"] input').isChecked(), true);
  assert.equal(await metin(page, '#rezToplam'), '9.000 ₺'); // 1.500 ₺ x 2 yetişkin x 3 gece; çocuk ücretsiz
  assert.equal(await metin(page, '#rezKapora'), '2.700 ₺');
  assert.match(await metin(page, '#rezOzetDl'), /14\.02\.2027 – 17\.02\.2027 · 3 gece/);
  assert.match(await metin(page, '#rezDokum'), /1 çocuk · ücretsiz/);
  await bilgileriDoldur(page, { ad: 'Can Demir', tel: '+90 (533) 000 00 00' });
  assert.equal(await page.locator('#rezTelefon').inputValue(), '5330000000');
  await page.getByRole('button', { name: 'Rezervasyonu oluştur' }).click();
  await page.locator('#rezSonuc').waitFor({ state: 'visible' });
  assert.match(await metin(page, '#rezKod'), /^AY-/);
  const mesaj = decodeURIComponent((await page.locator('#rezWa').getAttribute('href')).split('text=')[1]);
  assert.match(mesaj, /Can Demir/); assert.match(mesaj, /14\.02\.2027 – 17\.02\.2027/); assert.match(mesaj, /Konaklama · Lüks çadır × 1/);
  assert.deepEqual(hatalar, []);
  await ctx.close();
});

test('dolu tip seçilemez (konaklamada "kendi", pakette "normal")', async () => {
  const { ctx, page, hatalar } = await sayfaAc();
  await page.goto(`${SITE}/rezervasyon.html?giris=2027-03-01&cikis=2027-03-03`);
  const kart = page.locator('.rez-tip[data-tip="kendi"]');
  assert.match(await kart.textContent(), /Dolu/);
  assert.equal(await kart.locator('input').isDisabled(), true);
  await kart.click({ force: true });
  assert.equal(await kart.locator('input').isChecked(), false);
  assert.equal(await page.locator('.rez-tip[data-tip="luks"] input').isChecked(), true, 'seçim değişmedi');
  assert.match(await page.locator('.rez-tip[data-tip="luks"]').textContent(), /Müsait/);
  // Paket: Sanat Haftası "normal" dolu
  await page.goto(`${SITE}/rezervasyon.html?etkinlik=sanat-haftasi-2027`);
  const n = page.locator('.rez-tip[data-tip="normal"]');
  assert.equal(await n.locator('input').isDisabled(), true);
  assert.match(await n.textContent(), /Dolu/);
  // Yılbaşı: hepsi "az" -> "Az kaldı" etiketi, seçilebilir
  await page.selectOption('#rezPaket', 'ornek-yilbasi-2026');
  assert.match(await page.locator('.rez-tip[data-tip="normal"]').textContent(), /Az kaldı/);
  assert.equal(await page.locator('.rez-tip[data-tip="normal"] input').isDisabled(), false);
  assert.deepEqual(hatalar, []);
  await ctx.close();
});

test('kapasite uyarısı: 4 yetişkin + 1 çocuk 1 lüks çadıra sığmaz; fiyat sorulmaz, gönderilmez; çadır artınca düzelir', async () => {
  const { ctx, page, hatalar, fiyatlar, rezler } = await sayfaAc();
  await page.goto(`${SITE}/rezervasyon.html?giris=2027-03-01&cikis=2027-03-03&yetiskin=4`);
  await fiyatHazir(page);
  const once = fiyatlar().length;
  await page.getByRole('button', { name: 'Çocuk (0–12 yaş, ücretsiz): artır' }).click();
  const k = page.locator('#rezKapasite');
  await page.waitForFunction(() => document.getElementById('rezKapasite').classList.contains('uyari'));
  assert.match(await k.innerText(), /5 kişi 1 × lüks çadır kapasitesini aşıyor .*En az 2 çadır/);
  assert.equal(await page.locator('#rezCadir').getAttribute('aria-invalid'), 'true');
  assert.equal(await metin(page, '#rezToplam'), '—');
  assert.match(await metin(page, '#rezFiyatDurum'), /sığmıyor/);
  await page.waitForTimeout(500);
  assert.equal(fiyatlar().length, once, 'kapasite aşılınca fiyat isteği gitmez');
  await bilgileriDoldur(page);
  await page.getByRole('button', { name: 'Rezervasyonu oluştur' }).click();
  assert.equal(rezler().length, 0);
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'rezCadir');
  await page.getByRole('button', { name: 'Çadır sayısı: artır' }).click();
  await fiyatHazir(page);
  assert.equal(await k.evaluate((e) => e.classList.contains('uyari')), false);
  assert.match(await k.innerText(), /2 × lüks çadır · en çok 8 kişi/);
  assert.deepEqual(hatalar, []);
  await ctx.close();
});

test('KVKK işaretlenmeden gönderilemez', async () => {
  const { ctx, page, hatalar, rezler } = await sayfaAc();
  await page.goto(`${SITE}/rezervasyon.html?etkinlik=yilbasi-2026`);
  await fiyatHazir(page);
  await bilgileriDoldur(page, { kvkk: false });
  await page.getByRole('button', { name: 'Rezervasyonu oluştur' }).click();
  assert.equal(rezler().length, 0, 'istek gitmedi');
  assert.match(await metin(page, '#rezKvkkHata'), /aydınlatma metnini okuduğunuzu onaylayın/);
  assert.equal(await page.locator('#rezKvkk').getAttribute('aria-invalid'), 'true');
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'rezKvkk');
  assert.equal(await page.locator('#rezSonuc').isVisible(), false);
  assert.equal(await page.locator('#rezKvkkSatir a[href="kvkk.html"]').count(), 1, 'aydınlatma metni bağlantısı');
  await page.check('#rezKvkk');
  await page.getByRole('button', { name: 'Rezervasyonu oluştur' }).click();
  await page.locator('#rezSonuc').waitFor({ state: 'visible' });
  assert.equal(rezler().length, 1);
  assert.equal(rezler()[0].govde.kvkkOnay, true);
  assert.deepEqual(hatalar, []);
  await ctx.close();
});

test('e-posta isteğe bağlı: boş bırakılınca rezervasyon oluşur ve gövdede eposta yok; yanlış biçim yine uyarılır', async () => {
  const { ctx, page, hatalar, rezler } = await sayfaAc();
  await page.goto(`${SITE}/rezervasyon.html?etkinlik=yilbasi-2026`);
  assert.equal(await page.locator('label[for="rezEposta"]').textContent(), 'E-posta (isteğe bağlı)');
  assert.equal(await page.locator('#rezEposta').getAttribute('required'), null);
  await fiyatHazir(page);
  await bilgileriDoldur(page, { eposta: 'yanlis@' });
  await page.getByRole('button', { name: 'Rezervasyonu oluştur' }).click();
  assert.equal(rezler().length, 0, 'yanlış biçimli e-posta gönderilmez');
  assert.match(await metin(page, '#rezEpostaHata'), /Geçerli bir e-posta/);
  await page.fill('#rezEposta', '');
  await page.getByRole('button', { name: 'Rezervasyonu oluştur' }).click();
  await page.locator('#rezSonuc').waitFor({ state: 'visible' });
  assert.equal(rezler().length, 1);
  assert.equal('eposta' in rezler()[0].govde, false, 'boş e-posta gönderilmez');
  assert.deepEqual(hatalar, []);
  await ctx.close();
});

test('yerYok: sunucu "yerYok" dönerse nedene göre mesaj; form yerinde kalır', async () => {
  const { ctx, page, hatalar } = await sayfaAc();
  await senaryo(page, 'yerYok');
  await page.goto(`${SITE}/rezervasyon.html?etkinlik=yilbasi-2026`);
  await fiyatHazir(page);
  await bilgileriDoldur(page);
  await page.getByRole('button', { name: 'Rezervasyonu oluştur' }).click();
  await page.waitForFunction(() => document.getElementById('rezMesaj').textContent.length > 0);
  assert.equal(await metin(page, '#rezMesaj'), YERYOK_TR);
  assert.equal(await page.locator('#rezMesaj').getAttribute('role'), 'alert');
  assert.equal(await page.locator('#rezForm').isVisible(), true);
  assert.equal(await page.locator('#rezSonuc').isVisible(), false);
  // Sunucu 409 döndüğü için tarayıcı "Failed to load resource" yazar; bu bilerek.
  assert.deepEqual(hatalar.filter((h) => !/Failed to load resource.*409/.test(h)), []);
  await ctx.close();
});

test('siteFiyat uygun:false: neden metni özet kutusunda (kapali)', async () => {
  const { ctx, page, hatalar } = await sayfaAc();
  await page.route(`${SAHTE}/siteFiyat`, (r) => r.continue({ url: `${SAHTE}/siteFiyat?senaryo=kapali` }));
  await page.goto(`${SITE}/rezervasyon.html?etkinlik=yilbasi-2026`);
  await page.waitForFunction(() => document.getElementById('rezFiyatDurum').classList.contains('uyari'));
  assert.match(await metin(page, '#rezFiyatDurum'), /online satışa kapalı/);
  assert.equal(await metin(page, '#rezToplam'), '—');
  assert.deepEqual(hatalar, []);
  await ctx.close();
});

test('canlı fiyat: değişiklikten sonra 300 ms beklenir, art arda değişikliklerde tek istek gider', async () => {
  const { ctx, page, fiyatlar } = await sayfaAc();
  await page.goto(`${SITE}/rezervasyon.html?etkinlik=yilbasi-2026`);
  await fiyatHazir(page);
  await page.waitForTimeout(400);
  const once = fiyatlar().length;
  const art = page.getByRole('button', { name: 'Yetişkin: artır' });
  await art.click(); await art.click(); // 2 -> 4 yetişkin (lüks çadır en çok 4)
  await page.waitForTimeout(150);
  assert.equal(fiyatlar().length, once, '300 ms dolmadan istek yok');
  await page.waitForFunction(() => document.getElementById('rezToplam').textContent === '38.000 ₺'); // 9.500 x 4
  await page.waitForTimeout(400);
  assert.equal(fiyatlar().length, once + 1, 'tek istek');
  assert.equal(fiyatlar().at(-1).govde.yetiskin, 4);
  await ctx.close();
});

test('ağ hatası: rezervasyon oluştu ama yanıt gelmedi -> İş 009 metni; aynı formla yeniden gönderim AYNI istekId ile aynı kodu alır', async () => {
  const { ctx, page, hatalar, rezler } = await sayfaAc();
  await senaryo(page, 'kayitSonraAg', 1);
  await page.goto(`${SITE}/rezervasyon.html?etkinlik=yilbasi-2026`);
  await fiyatHazir(page);
  await bilgileriDoldur(page);
  await page.getByRole('button', { name: 'Rezervasyonu oluştur' }).click();
  await page.waitForFunction(() => document.getElementById('rezMesaj').textContent.length > 0);
  assert.equal(await metin(page, '#rezMesaj'), AG_TR);
  assert.equal(await page.locator('#rezGonder').isEnabled(), true);
  // Not: Chromium, yanıtsız kopan bağlantıdaki POST'u kendiliğinden bir kez daha deneyebilir; o deneme de aynı
  // istekId'yi taşır ve sahte sunucu onu "_tekrar" olarak yanıtlar (yine kopararak). Yeni kayıt yalnız ilki.
  const kayit = (await (await fetch(`${SAHTE}/_kayitlar`)).json()).filter((k) => k.uc === 'siteRezervasyon');
  assert.ok(kayit.length >= 1);
  assert.equal(new Set(kayit.map((k) => k.govde.istekId)).size, 1);
  assert.equal(kayit.filter((k) => !k.yanit._tekrar).length, 1, 'sunucuda tek kayıt');
  const ilkKod = kayit[0].yanit.kod;
  assert.match(ilkKod, /^AY-/, 'sunucuda kayıt oluşmuştu');
  // Formu değiştirmeden yeniden gönder
  await page.getByRole('button', { name: 'Rezervasyonu oluştur' }).click();
  await page.locator('#rezSonuc').waitFor({ state: 'visible' });
  const r = rezler();
  assert.equal(r.length, 2, 'sayfadan iki gönderim');
  assert.equal(r[1].govde.istekId, r[0].govde.istekId, 'aynı istekId');
  assert.equal(await metin(page, '#rezKod'), ilkKod, 'aynı kod: çift kayıt yok');
  const kayit2 = (await (await fetch(`${SAHTE}/_kayitlar`)).json()).filter((k) => k.uc === 'siteRezervasyon');
  assert.equal(kayit2.at(-1).yanit._tekrar, true);
  assert.equal(kayit2.filter((k) => !k.yanit._tekrar).length, 1, 'hâlâ tek kayıt');
  assert.deepEqual(hatalar.filter((h) => !/Failed to load resource|ERR_EMPTY_RESPONSE|ERR_CONNECTION/.test(h)), []);
  await ctx.close();
});

test('istek kimliği: ağ hatasından sonra form değişirse yeni istekId (başarıdan sonra yenileme birim testinde)', async () => {
  const { ctx, page, rezler } = await sayfaAc();
  await senaryo(page, 'ag', 1);
  await page.goto(`${SITE}/rezervasyon.html?etkinlik=yilbasi-2026`);
  await fiyatHazir(page);
  await bilgileriDoldur(page);
  await page.getByRole('button', { name: 'Rezervasyonu oluştur' }).click();
  await page.waitForFunction(() => document.getElementById('rezMesaj').textContent.length > 0);
  await page.fill('#rezNot', 'Geç saatte geleceğiz.');
  await page.getByRole('button', { name: 'Rezervasyonu oluştur' }).click();
  await page.locator('#rezSonuc').waitFor({ state: 'visible' });
  const [a, b] = rezler();
  assert.notEqual(b.govde.istekId, a.govde.istekId, 'form değişti: yeni kimlik');
  assert.equal(b.govde.not, 'Geç saatte geleceğiz.');
  await ctx.close();
});

test('tuzak alanı: görünmez, tab sırasında yok, autocomplete=off', async () => {
  const { ctx, page } = await sayfaAc();
  await page.goto(`${SITE}/rezervasyon.html`);
  const web = page.locator('#rezWeb');
  assert.equal(await web.getAttribute('tabindex'), '-1');
  assert.equal(await web.getAttribute('autocomplete'), 'off');
  assert.equal(await web.getAttribute('name'), 'web');
  const kutu = await web.boundingBox();
  assert.ok(!kutu || kutu.x + kutu.width < 0, 'ekran dışında');
  assert.equal(await page.locator('.rez-tuzak').getAttribute('aria-hidden'), 'true');
  // Tab ile gezerken hiç odaklanmaz
  await page.locator('#rezNot').focus();
  for (let i = 0; i < 3; i++) { await page.keyboard.press('Tab'); assert.notEqual(await page.evaluate(() => document.activeElement?.id), 'rezWeb'); }
  await ctx.close();
});

test('klavye: tür, tip, sayaç, alanlar, KVKK ve gönderim yalnız klavyeyle', async () => {
  const { ctx, page, hatalar } = await sayfaAc();
  await page.goto(`${SITE}/rezervasyon.html?giris=2027-03-01&cikis=2027-03-03`);
  await fiyatHazir(page);
  // Tür radyoları ok tuşlarıyla
  await page.locator('input[name="tur"][value="konaklama"]').focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.locator('input[name="tur"][value="paket"]').isChecked(), true);
  await page.keyboard.press('ArrowLeft');
  assert.equal(await page.locator('input[name="tur"][value="konaklama"]').isChecked(), true);
  // Tip radyoları: luks -> normal (kendi dolu, atlanır)
  await page.locator('input[name="tip"][value="luks"]').focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.locator('input[name="tip"][value="normal"]').isChecked(), true);
  // Sayaç düğmesi Enter ile
  await page.getByRole('button', { name: 'Yetişkin: artır' }).focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#rezYetiskin').inputValue(), '3');
  await fiyatHazir(page);
  await page.locator('#rezAd').focus();
  await page.keyboard.type('Ayşe Kaya');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'rezTelefon');
  await page.keyboard.type('05551112233');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'rezEposta');
  await page.keyboard.type('ayse@ornek.com');
  await page.keyboard.press('Tab'); // not
  await page.keyboard.press('Tab'); // KVKK (tuzak alanı atlanır)
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'rezKvkk');
  await page.keyboard.press('Space');
  await page.keyboard.press('Tab'); // aydınlatma metni bağlantısı
  await page.keyboard.press('Tab'); // gönder
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'rezGonder');
  await page.keyboard.press('Enter');
  await page.locator('#rezSonuc').waitFor({ state: 'visible' });
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'rezSonucBaslik', 'sonuç başlığına odak');
  assert.deepEqual(hatalar, []);
  await ctx.close();
});

test('EN sayfa: /en/booking.html İngilizce; paket ön seçimi; hata ve sonuç İngilizce', async () => {
  const { ctx, page, hatalar, rezler } = await sayfaAc();
  await page.goto(`${SITE}/en/new-year.html`);
  const bag = page.getByRole('link', { name: 'Info & Booking' });
  assert.equal(await bag.getAttribute('href'), 'booking.html?paket=ornek-yilbasi-2026');
  await senaryo(page, 'sinir', 1);
  await bag.click();
  await page.waitForURL(/\/en\/booking\.html\?paket=/);
  assert.equal(await page.locator('html').getAttribute('lang'), 'en');
  assert.equal(await metin(page, 'h1'), 'BOOKING');
  assert.equal(await page.locator('#rezPaket option').count(), 1, 'yalnız İngilizcesi olan paket (Sanat Haftası en:null)');
  await fiyatHazir(page);
  assert.equal(await metin(page, '#rezToplam'), '₺19,000');
  assert.match(await metin(page, '#rezKaporaEtiket'), /Deposit due now \(30%\)/);
  assert.equal(await page.locator('#rezKvkkSatir a[href="privacy.html"]').count(), 1);
  await bilgileriDoldur(page, { ad: 'John Smith', tel: '+44 20 7946 0958', eposta: 'john@example.com' });
  assert.equal(await page.locator('#rezTelefon').inputValue(), '+442079460958');
  await page.getByRole('button', { name: 'Create booking' }).click();
  await page.waitForFunction(() => document.getElementById('rezMesaj').textContent.length > 0);
  assert.match(await metin(page, '#rezMesaj'), /daily limit/);
  await page.getByRole('button', { name: 'Create booking' }).click();
  await page.locator('#rezSonuc').waitFor({ state: 'visible' });
  assert.match(await metin(page, '#rezSonucBaslik'), /Your booking has been received/);
  assert.match(await metin(page, '.rez-uyari'), /If the deposit does not arrive by then, the booking is cancelled\./);
  const mesaj = decodeURIComponent((await page.locator('#rezWa').getAttribute('href')).split('text=')[1]);
  assert.match(mesaj, /Booking code: AY-/); assert.match(mesaj, /John Smith/); assert.match(mesaj, /31 Dec 2026 – 3 Jan 2027/);
  assert.equal(rezler()[1].govde.dil, 'en');
  assert.equal(rezler()[1].govde.istekId, rezler()[0].govde.istekId, 'sınır hatasında form değişmedi: aynı kimlik');
  assert.deepEqual(hatalar.filter((h) => !/Failed to load resource.*429/.test(h)), []);
  await ctx.close();
});

test('390 genişlik: yatay kayma yok', async () => {
  for (const yol of ['/rezervasyon.html?etkinlik=yilbasi-2026', '/en/booking.html', '/kvkk.html', '/en/privacy.html']) {
    const { ctx, page, hatalar } = await sayfaAc(390);
    await page.goto(SITE + yol, { waitUntil: 'networkidle' });
    const kayma = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.equal(kayma, 0, yol);
    assert.deepEqual(hatalar, [], yol);
    await ctx.close();
  }
});

test('menü ve alt bilgi: "Rezervasyon" rezervasyon sayfasına, "Gizlilik Politikası" aydınlatma metnine gider', async () => {
  const { ctx, page } = await sayfaAc();
  const durumlar = [
    ['/index.html', 'rezervasyon.html', 'kvkk.html'],
    ['/adrasan.html', 'rezervasyon.html', 'kvkk.html'],
    ['/en/index.html', 'booking.html', 'privacy.html'],
    ['/en/contact.html', 'booking.html', 'privacy.html'],
    ['/etkinlik/sanat-haftasi-2027', '../rezervasyon.html', '../kvkk.html'],
  ];
  for (const [yol, rez, kvkk] of durumlar) {
    await page.goto(SITE + yol);
    assert.equal(await page.locator('.header .hr-link').getAttribute('href'), rez, yol + ' üst menü');
    assert.equal(await page.locator('.footer a', { hasText: /^(Rezervasyon|Book Now)$/ }).getAttribute('href'), rez, yol + ' alt bilgi');
    assert.equal(await page.locator('.footer a', { hasText: /^(Gizlilik Politikası|Privacy Policy)$/ }).getAttribute('href'), kvkk, yol + ' gizlilik');
  }
  await page.goto(`${SITE}/index.html`);
  await page.locator('.header .hr-link').click();
  await page.waitForURL(/\/rezervasyon\.html$/);
  assert.equal(await page.locator('#rezForm').isVisible(), true);
  await ctx.close();
});

// ---------- PY: siteden en çok 3 çadır ve 14 gece ----------
const BUYUK_GRUP_TR = "Daha büyük gruplar ya da uzun konaklama için WhatsApp'tan yazın";

test('sınır: çadır sayacı 3te durur; sınırda "Daha büyük gruplar..." notu ve WhatsApp bağlantısı', async () => {
  const { ctx, page, hatalar, fiyatlar } = await sayfaAc();
  await page.goto(`${SITE}/rezervasyon.html?giris=2027-03-01&cikis=2027-03-03`);
  await fiyatHazir(page);
  const not = page.locator('#rezSinirNot');
  assert.equal(await not.isVisible(), false, '1 çadırda not yok');
  assert.equal(await page.locator('#rezCadir').getAttribute('max'), '3');
  const art = page.getByRole('button', { name: 'Çadır sayısı: artır' });
  for (let i = 0; i < 4; i++) await art.click();
  assert.equal(await page.locator('#rezCadir').inputValue(), '3');
  assert.equal(await not.isVisible(), true);
  assert.match(await not.innerText(), new RegExp(BUYUK_GRUP_TR));
  const wa = await not.locator('a').getAttribute('href');
  assert.ok(wa.startsWith('https://wa.me/905365794398?text='));
  await fiyatHazir(page);
  assert.equal(fiyatlar().at(-1).govde.cadirSayisi, 3, '3 çadır fiyatı sorulur');
  // Elle 5 yazılsa da 3'e iner
  await page.fill('#rezCadir', '5');
  await page.locator('#rezCadir').blur();
  assert.equal(await page.locator('#rezCadir').inputValue(), '3');
  assert.deepEqual(hatalar, []);
  await ctx.close();
});

test('sınır: çıkış en çok 14 gece sonrası; ana sayfadan gelen 20 gece KIRPILMAZ, uyarı çıkar, fiyat sorulmaz, gönderilemez', async () => {
  const { ctx, page, hatalar, fiyatlar, rezler } = await sayfaAc();
  await page.goto(`${SITE}/`);
  await page.fill('#checkin', '2027-02-01');
  await page.fill('#checkout', '2027-02-21');
  await page.locator('#booking button[type="submit"]').click();
  await page.waitForURL(/rezervasyon\.html\?/);
  assert.equal(await page.locator('#rezCikis').inputValue(), '2027-02-21', 'aralık kırpılmadı');
  assert.equal(await page.locator('#rezCikis').getAttribute('max'), '2027-02-15', 'seçici en çok 14 gece');
  await page.waitForFunction(() => document.getElementById('rezFiyatDurum').classList.contains('uyari'));
  assert.match(await metin(page, '#rezFiyatDurum'), /en çok 14 gecelik/);
  assert.match(await metin(page, '#rezTarihHata'), /en çok 14 gecelik/);
  assert.equal(await page.locator('#rezCikis').getAttribute('aria-invalid'), 'true');
  assert.equal(await page.locator('#rezSinirNot').isVisible(), true);
  await page.waitForTimeout(500);
  assert.equal(fiyatlar().length, 0, '14 geceyi aşan aralıkta fiyat sorulmaz');
  await bilgileriDoldur(page);
  await page.getByRole('button', { name: 'Rezervasyonu oluştur' }).click();
  assert.equal(rezler().length, 0, 'gönderilmez');
  // 14 geceye inince düzelir (sınırda not yine görünür)
  await page.fill('#rezCikis', '2027-02-15');
  await page.locator('#rezCikis').dispatchEvent('change');
  await fiyatHazir(page);
  assert.equal(fiyatlar().at(-1).govde.cikis, '2027-02-15');
  assert.equal(await page.locator('#rezSinirNot').isVisible(), true, '14 gece: sınırda');
  assert.equal(await page.locator('#rezCikis').getAttribute('aria-invalid'), 'false');
  assert.deepEqual(hatalar, []);
  await ctx.close();
});

test('415: uç nokta 415 dönerse metin "gecersiz" ile eşlenir ve WhatsApp notu görünür', async () => {
  const { ctx, page, hatalar } = await sayfaAc();
  await senaryo(page, '415');
  await page.goto(`${SITE}/rezervasyon.html?etkinlik=yilbasi-2026`);
  await fiyatHazir(page);
  await bilgileriDoldur(page);
  await page.getByRole('button', { name: 'Rezervasyonu oluştur' }).click();
  await page.waitForFunction(() => document.getElementById('rezMesaj').textContent.length > 0);
  assert.match(await metin(page, '#rezMesaj'), /en çok 3 çadır ve 14 gece.*WhatsApp/);
  assert.equal(await page.locator('#rezSinirNot').isVisible(), true);
  assert.deepEqual(hatalar.filter((h) => !/Failed to load resource.*415/.test(h)), []);
  await ctx.close();
});

test('yabancı telefon: +49 ile rezervasyon oluşur (maske +4915123456789)', async () => {
  const { ctx, page, hatalar, rezler } = await sayfaAc();
  await page.goto(`${SITE}/rezervasyon.html?giris=2027-03-01&cikis=2027-03-04`);
  await fiyatHazir(page);
  await bilgileriDoldur(page, { ad: 'Lena Müller', tel: '+49 151 2345 6789', eposta: 'lena@beispiel.de' });
  assert.equal(await page.locator('#rezTelefon').inputValue(), '+4915123456789');
  await page.getByRole('button', { name: 'Rezervasyonu oluştur' }).click();
  await page.locator('#rezSonuc').waitFor({ state: 'visible' });
  assert.equal(rezler()[0].govde.telefon, '+4915123456789');
  assert.match(await metin(page, '#rezKod'), /^AY-/);
  assert.deepEqual(hatalar, []);
  await ctx.close();
});
