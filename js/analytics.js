/* Ay Işığım Camping — GA4 lead events (event delegation, no dependencies) */
(() => {
  const send = (name, params) => {
    if (typeof gtag === 'function') gtag('event', name, params);
  };

  const MAPS = /(maps\.google\.|google\.[a-z.]+\/maps|goo\.gl\/maps|maps\.app\.goo\.gl|share\.google)/i;

  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    const href = a.getAttribute('href');
    const params = { link_url: a.href, sayfa: location.pathname };

    if (/^tel:/i.test(href)) send('telefon_tiklama', params);
    else if (/wa\.me|whatsapp/i.test(href)) send('whatsapp_tiklama', params);
    else if (/^mailto:/i.test(href)) send('eposta_tiklama', params);
    else if (MAPS.test(href)) send('yol_tarifi_tiklama', params);
  }, { capture: true });

  // Successful form submissions are announced by main.js as a "site:lead" event.
  document.addEventListener('site:lead', e => {
    send('generate_lead', { form_adi: (e.detail && e.detail.form) || 'form', sayfa: location.pathname });
  });
})();
