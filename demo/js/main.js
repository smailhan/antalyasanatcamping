/* Ay Işığım Camping — etkileşimler */
(() => {
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];

  /* ---------- Hero slider ---------- */
  const slides = $$('.slide');
  const dotsWrap = $('#dots');
  const DURATION = 6000;
  let current = 0;
  let timer;

  slides.forEach((_, i) => {
    const b = document.createElement('button');
    b.setAttribute('aria-label', `Slayt ${i + 1}`);
    b.style.setProperty('--dur', DURATION + 'ms');
    b.addEventListener('click', () => go(i));
    dotsWrap.appendChild(b);
  });
  const dots = $$('button', dotsWrap);

  function go(i) {
    slides[current].classList.remove('is-active');
    dots[current].classList.remove('active');
    current = (i + slides.length) % slides.length;
    slides[current].classList.add('is-active');
    // restart progress animation
    void dots[current].offsetWidth;
    dots[current].classList.add('active');
    clearTimeout(timer);
    timer = setTimeout(() => go(current + 1), DURATION);
  }
  $('.arrow.prev').addEventListener('click', () => go(current - 1));
  $('.arrow.next').addEventListener('click', () => go(current + 1));

  // swipe on touch devices
  let startX = null;
  const hero = $('#hero');
  hero.addEventListener('touchstart', e => { startX = e.touches[0].clientX; }, { passive: true });
  hero.addEventListener('touchend', e => {
    if (startX === null) return;
    const dx = e.changedTouches[0].clientX - startX;
    if (Math.abs(dx) > 50) go(current + (dx < 0 ? 1 : -1));
    startX = null;
  });
  go(0);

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

  /* ---------- Booking form ---------- */
  const fmt = d => d.toISOString().slice(0, 10);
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

  $('#booking').addEventListener('submit', e => {
    e.preventDefault();
    const nights = Math.round((new Date(co.value) - new Date(ci.value)) / 864e5);
    $('#formMsg').textContent =
      `${nights} gece · ${$('#guests').value} · ${$('#acc').value} için talebiniz alındı. En kısa sürede dönüş yapacağız.`;
  });

  $('#newsletter').addEventListener('submit', e => {
    e.preventDefault();
    const input = $('input', e.target);
    input.value = '';
    input.placeholder = 'Teşekkürler! Kaydınız alındı.';
  });

  /* ---------- Live temperature (Adrasan) ---------- */
  fetch('https://api.open-meteo.com/v1/forecast?latitude=36.30&longitude=30.47&current=temperature_2m')
    .then(r => r.json())
    .then(d => {
      const t = d?.current?.temperature_2m;
      if (typeof t === 'number') $('#temp').textContent = Math.round(t) + '°C';
    })
    .catch(() => {});

  $('#year').textContent = new Date().getFullYear();
})();
