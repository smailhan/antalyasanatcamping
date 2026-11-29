/* Ay Işığım Camping — etkileşimler */
(() => {
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];

  // UI language follows <html lang>: Turkish pages vs English pages under /en/
  const EN = (document.documentElement.lang || '').toLowerCase().startsWith('en');
  const T = (tr, en) => (EN ? en : tr);

  /* Local background images live in data-img and are resolved against the page
     (a relative url() inside --img would resolve against css/style.css). */
  $$('[data-img]').forEach(el => {
    el.style.setProperty('--img', `url('${new URL(el.dataset.img, document.baseURI).href}')`);
  });

  /* ---------- Hero slider (home page only) ---------- */
  const hero = $('#hero');
  if (hero) {
  const slides = $$('.slide');
  const dotsWrap = $('#dots');
  const DURATION = 6000;
  let current = 0;
  let timer;

  const durationOf = i => Number(slides[i].dataset.duration) || DURATION;

  slides.forEach((_, i) => {
    const b = document.createElement('button');
    b.setAttribute('aria-label', T(`Slayt ${i + 1}`, `Slide ${i + 1}`));
    b.style.setProperty('--dur', durationOf(i) + 'ms');
    b.addEventListener('click', () => go(i));
    dotsWrap.appendChild(b);
  });
  const dots = $$('button', dotsWrap);

  function go(i) {
    slides[current].classList.remove('is-active');
    dots[current].classList.remove('active');
    current = (i + slides.length) % slides.length;
    slides[current].classList.add('is-active');
    // play only the active slide's video
    slides.forEach((s, idx) => {
      const v = s.querySelector('video');
      if (!v) return;
      if (idx === current) v.play().catch(() => {});
      else v.pause();
    });
    // restart progress animation
    void dots[current].offsetWidth;
    dots[current].classList.add('active');
    clearTimeout(timer);
    timer = setTimeout(() => go(current + 1), durationOf(current));
  }
  $('.arrow.prev').addEventListener('click', () => go(current - 1));
  $('.arrow.next').addEventListener('click', () => go(current + 1));

  // swipe on touch devices
  let startX = null;
  hero.addEventListener('touchstart', e => { startX = e.touches[0].clientX; }, { passive: true });
  hero.addEventListener('touchend', e => {
    if (startX === null) return;
    const dx = e.changedTouches[0].clientX - startX;
    if (Math.abs(dx) > 50) go(current + (dx < 0 ? 1 : -1));
    startX = null;
  });
  go(0);
  }

  /* ---------- Header + back-to-top on scroll ---------- */
  const header = $('#header');
  const toTop = $('#toTop');
  const banners = $$('.banner');

  function onScroll() {
    const y = window.scrollY;
    header.classList.toggle('scrolled', y > 60);
    toTop.classList.toggle('show', y > 600);

    // subtle parallax on banners
    banners.forEach(b => {
      const r = b.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) return;
      const p = (r.top + r.height / 2 - innerHeight / 2) / innerHeight;
      b.style.setProperty('--parallax', (p * -60).toFixed(1) + 'px');
    });
  }
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  toTop.addEventListener('click', () => scrollTo({ top: 0, behavior: 'smooth' }));

  /* ---------- Mobile menu ---------- */
  const burger = $('#burger');
  const nav = $('#nav');
  burger.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    burger.classList.toggle('open', open);
    header.classList.toggle('menu-open', open);
    document.body.style.overflow = open ? 'hidden' : '';
  });
  $$('a', nav).forEach(a => a.addEventListener('click', () => {
    nav.classList.remove('open');
    burger.classList.remove('open');
    header.classList.remove('menu-open');
    document.body.style.overflow = '';
  }));

  /* ---------- Reveal on scroll ---------- */
  const io = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
  $$('.reveal').forEach(el => io.observe(el));

  /* ---------- Booking form (home page only) ---------- */
  if ($('#booking')) {
  // local date as YYYY-MM-DD (toISOString would use UTC and show yesterday after midnight)
  const fmt = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const today = new Date();
  const tomorrow = new Date(Date.now() + 864e5);
  const ci = $('#checkin');
  const co = $('#checkout');
  ci.value = fmt(today); ci.min = fmt(today);
  co.value = fmt(tomorrow); co.min = fmt(tomorrow);
  ci.addEventListener('change', () => {
    const next = new Date(new Date(ci.value).getTime() + 864e5);
    co.min = fmt(next);
    if (co.value <= ci.value) co.value = fmt(next);
  });

  // 012-D2: the form now opens the booking page with the dates and guests carried over as parameters
  // (/rezervasyon.html, /en/booking.html). "2 Yetişkin + 1 Çocuk" / "2 Adults + 1 Child" -> yetiskin=2&cocuk=1.
  $('#booking').addEventListener('submit', e => {
    e.preventDefault();
    const n = ($('#guests').value.match(/\d+/g) || []).map(Number);
    const q = new URLSearchParams({ tur: 'konaklama', giris: ci.value, cikis: co.value, yetiskin: String(n[0] || 2), cocuk: String(n[1] || 0) });
    location.href = `${EN ? 'booking.html' : 'rezervasyon.html'}?${q}`;
  });
  }

  $('#newsletter').addEventListener('submit', e => {
    e.preventDefault();
    const input = $('input', e.target);
    input.value = '';
    input.placeholder = T('Teşekkürler! Kaydınız alındı.', 'Thank you! You are subscribed.');
  });

  /* ---------- Live temperature (Adrasan) ---------- */
  fetch('https://api.open-meteo.com/v1/forecast?latitude=36.30&longitude=30.47&current=temperature_2m')
    .then(r => r.json())
    .then(d => {
      const t = d?.current?.temperature_2m;
      if (typeof t === 'number') $('#temp').textContent = Math.round(t) + '°C';
    })
    .catch(() => {});

  /* ---------- Contact form (contact page) ---------- */
  const cf = $('#contactForm');
  if (cf) {
    cf.addEventListener('submit', e => {
      e.preventDefault();
      let ok = true;
      $$('[required]', cf).forEach(el => {
        const bad = el.type === 'checkbox' ? !el.checked : !el.value.trim();
        (el.closest('.field') || el.closest('.consent')).classList.toggle('invalid', bad);
        if (bad) ok = false;
      });
      const email = $('#cf-email');
      if (email.value && !email.checkValidity()) { email.closest('.field').classList.add('invalid'); ok = false; }
      const msg = $('#contactMsg');
      if (!ok) { msg.style.color = '#a0412f'; msg.textContent = T('Lütfen işaretli alanları doldurun.', 'Please fill in the highlighted fields.'); return; }
      // Send the form as a prefilled WhatsApp message to the campsite.
      const lines = [
        T('Merhaba, web sitesinden yazıyorum.', 'Hello, I am writing from your website.'),
        `${T('Konu', 'Subject')}: ${$('#cf-topic').value}`,
        `${T('Ad Soyad', 'Name')}: ${$('#cf-name').value.trim()}`,
        `${T('Telefon', 'Phone')}: ${$('#cf-phone').value.trim()}`,
        email.value ? `${T('E-posta', 'Email')}: ${email.value.trim()}` : '',
        '',
        $('#cf-message').value.trim(),
      ].filter((l, i, a) => l !== '' || a[i - 1] !== '');
      window.open(`https://wa.me/${cf.dataset.whatsapp}?text=${encodeURIComponent(lines.join('\n'))}`, '_blank', 'noopener');
      document.dispatchEvent(new CustomEvent('site:lead', { detail: { form: 'iletisim_formu' } }));
      msg.style.color = '';
      const first = $('#cf-name').value.trim().split(' ')[0];
      msg.textContent = T(`Teşekkürler ${first}! Mesajınız WhatsApp'ta hazırlandı; göndermek için WhatsApp'ta "Gönder"e dokunun.`,
        `Thank you ${first}! Your message is ready in WhatsApp; tap "Send" in WhatsApp to deliver it.`);
      cf.reset();
    });
    $$('input, textarea', cf).forEach(el => el.addEventListener('input', () => {
      (el.closest('.field') || el.closest('.consent'))?.classList.remove('invalid');
    }));
  }

  /* ---------- Google rating block (contact page) ---------- */
  const rb = $('#google-rating');
  if (rb) {
    const rating = parseFloat(rb.dataset.rating);
    const count = parseInt(rb.dataset.count, 10);
    if (rating > 0) {
      $('.rating-score', rb).hidden = false;
      $('.rating-value', rb).textContent = rating.toFixed(1).replace('.', ',');
      $('.stars-fill', rb).style.width = `${(rating / 5) * 100}%`;
      $('.rating-count span', rb).textContent = count > 0 ? count : '';
      $('.rating-invite', rb).textContent = T('Misafirlerimiz bizi anlatıyor', 'What our guests say');
      rb.classList.add('has-score');
    }
  }

  /* ---------- New Year countdown ---------- */
  const cd = $('#countdown');
  if (cd) {
    const target = new Date(cd.dataset.target).getTime();
    const set = (u, v) => {
      const el = $(`[data-unit="${u}"]`, cd);
      if (el) el.textContent = u === 'd' ? String(v) : String(v).padStart(2, '0');
    };
    const tick = () => {
      const diff = Math.max(0, target - Date.now());
      set('d', Math.floor(diff / 864e5));
      set('h', Math.floor(diff / 36e5) % 24);
      set('m', Math.floor(diff / 6e4) % 60);
      if (diff === 0) cd.classList.add('started');
    };
    tick();
    setInterval(tick, 30000);
  }

  $('#year').textContent = new Date().getFullYear();

  /* ---------- Cookie consent (KVKK) for Google Analytics ----------
     The GA4 tag sits in every page's <head> with Consent Mode defaults set to
     "denied". This banner records the visitor's choice and updates consent. */
  const CONSENT_KEY = 'cookie-consent';
  const readConsent = () => { try { return localStorage.getItem(CONSENT_KEY); } catch { return null; } };
  const saveConsent = v => { try { localStorage.setItem(CONSENT_KEY, v); } catch { /* private mode */ } };
  const hasGtag = typeof window.gtag === 'function';

  function setAnalyticsConsent(v) {
    if (typeof window.gtag === 'function') window.gtag('consent', 'update', { analytics_storage: v });
  }

  function showBanner() {
    if ($('.cookie-banner')) return;
    const bar = document.createElement('div');
    bar.className = 'cookie-banner';
    bar.setAttribute('role', 'dialog');
    bar.setAttribute('aria-label', T('Çerez tercihleri', 'Cookie preferences'));
    bar.innerHTML = `
      <p>${T('Sitemizi nasıl kullandığınızı anlamak ve deneyiminizi iyileştirmek için ziyaret istatistiği çerezleri kullanmak istiyoruz. Onayınız olmadan bu çerezler çalışmaz.', 'We would like to use analytics cookies to understand how our site is used and to improve your experience. These cookies only run with your consent.')}</p>
      <div class="cookie-actions">
        <button type="button" class="btn btn-ghost" data-consent="denied">${T('Reddet', 'Decline')}</button>
        <button type="button" class="btn" data-consent="granted">${T('Kabul Et', 'Accept')}</button>
      </div>`;
    document.body.appendChild(bar);
    requestAnimationFrame(() => bar.classList.add('show'));
    bar.addEventListener('click', e => {
      const v = e.target.dataset.consent;
      if (!v) return;
      saveConsent(v);
      setAnalyticsConsent(v);
      bar.classList.remove('show');
      setTimeout(() => bar.remove(), 400);
    });
  }

  if (hasGtag) {
    // a stored "granted" choice is already applied in the <head> snippet
    const consent = readConsent();
    if (consent !== 'granted' && consent !== 'denied') showBanner();
    // "Çerez Tercihleri" link in the footer lets visitors change their choice
    const legal = $('.footer-bottom span');
    if (legal) {
      const a = document.createElement('a');
      a.href = '#';
      a.textContent = T('Çerez Tercihleri', 'Cookie Preferences');
      a.addEventListener('click', e => { e.preventDefault(); showBanner(); });
      legal.append(' | ', a);
    }
  }
})();
