/**
 * 012-D2 takip (B-1, XSS): <script> içine gömülen JSON (JSON-LD ve rezervasyon istemci verisi) veriden gelen
 * metinle kapatılamamalı. Koşum: pnpm test
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scriptJson, scriptIcinKacir } from '../src/veri/guvenliJson.ts';
import { jsonLd, SAYFALAR, type SayfaSeo } from '../src/veri/seo.ts';

const ZARARLI = '</script><script>alert(1)</script>';
const zararliEtkinlik = (): SayfaSeo => ({
  lang: 'tr', alt: { tr: 'etkinlik/x', en: null }, path: 'etkinlik/x', title: 't', desc: 'd', image: 'i', preload: 'p',
  ld: [{ '@type': 'Event', name: `Kamp ${ZARARLI}`, description: `Özet ${ZARARLI} & <!-- <b>`, url: 'https://x/?a=1&b=2' }],
});

test('JSON-LD: zararlı özet verildiğinde çıktıda </script> ve < > & geçmez', () => {
  const cikti = jsonLd(zararliEtkinlik());
  assert.equal(cikti.toLowerCase().includes('</script'), false);
  assert.equal(/[<>&]/.test(cikti), false);
  assert.match(cikti, /\\u003c\/script\\u003e\\u003cscript\\u003ealert\(1\)/);
});

test('JSON-LD: kaçış anlamı değiştirmez (JSON.parse aynı değeri verir)', () => {
  const cfg = zararliEtkinlik();
  assert.deepEqual(JSON.parse(jsonLd(cfg)), { '@context': 'https://schema.org', '@graph': cfg.ld });
});

test('JSON-LD: sabit sayfaların çıktısı bayt bayt eskisiyle aynı (içlerinde < > & yok)', () => {
  for (const [ad, cfg] of Object.entries(SAYFALAR)) {
    const eski = '\n' + JSON.stringify({ '@context': 'https://schema.org', '@graph': cfg.ld }, null, 2).split('\n').map((l) => '  ' + l).join('\n') + '\n  ';
    assert.equal(jsonLd(cfg as SayfaSeo), eski, ad);
  }
});

test('scriptJson: rezervasyon istemci verisi (paket adı) bloğu kapatamaz; U+2028/2029 da kaçırılır', () => {
  const v = { paketler: [{ ad: ZARARLI }], not: 'a\u2028b\u2029c' };
  const s = scriptJson(v);
  assert.equal(/[<>&\u2028\u2029]/.test(s), false);
  assert.deepEqual(JSON.parse(s), v);
  assert.equal(scriptIcinKacir('"&"'), '"\\u0026"');
});
