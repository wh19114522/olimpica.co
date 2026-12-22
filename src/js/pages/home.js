/* Home page. */
import { $, $$, escapeHtml, debounce } from '../util.js';
import { loadHome } from '../data.js';
import { cardHtml, registerCards, imgUrlFit } from '../catalog.js';
import { mountShell, mountCookieBar, mountEntryPopup, startCountdown, promoDeadline } from '../shell.js';

const MOBILE_HEROES = ['hero-01.jpg', 'hero-02.jpg', 'hero-03.png', 'hero-04.jpg'];

const BANNERS = [
  ['banner-01.jpg', '/ofertas/'],
  ['banner-02.png', '/categoria/?id=6000000'],
  ['banner-03.jpg', '/categoria/?id=900000000'],
  ['banner-04.png', '/ofertas/'],
  ['banner-05.png', '/categoria/?id=3000000'],
  ['banner-06.jpg', '/ofertas/'],
  ['banner-07.png', '/categoria/?id=8000000'],
  ['banner-08.jpg', '/ofertas/'],
  ['banner-09.png', '/categoria/?id=14000000'],
  ['banner-10.jpg', '/categoria/?id=11000000'],
  ['banner-11.jpg', '/ofertas/'],
  ['banner-12.png', '/categoria/?id=726000000'],
  ['banner-13.png', '/ofertas/'],
];

/** [imagen, etiqueta, enlace] — etiqueta ya viene impresa en cada tile (como el original) */
const TILES = [
  ['grid-cuidado.png', 'Medicamentos y dermo', '/categoria/?id=901000000'],
  ['grid-licores.png', 'Licores', '/buscar/?q=licores'],
  ['grid-frutas.png', 'Cuidado personal', '/categoria/?id=13000000'],
  ['grid-aseo.png', 'Frutas y verduras', '/buscar/?q=frutas'],
  ['grid-electro.png', 'Electrodomésticos', '/categoria/?id=6000000'],
  ['grid-impresoras.png', '¡Aprovéchalas!', '/ofertas/'],
  ['grid-celulares.png', 'Celulares', '/buscar/?q=celular'],
  ['grid-tv.png', 'Televisores', '/buscar/?q=televisor'],
  ['grid-cocina.png', 'Hogar', '/categoria/?id=3000000'],
  ['grid-informatica.png', 'Computadores', '/buscar/?q=computador'],
  ['grid-aires.png', 'Aires acondicionados', '/buscar/?q=aire%20acondicionado'],
  ['grid-ofertas.png', 'Navidad y juguetería', '/ofertas/'],
];

await mountShell({ home: true });
mountCookieBar();
mountEntryPopup();

const home = await loadHome().catch(() => null);

/* ---------------------------------------------------------------- banners */

const carousel = $('[data-hero]');
if (carousel) {
  const track = $('[data-hero-track]', carousel);
  const dots = $('[data-hero-dots]', carousel);
  track.innerHTML = BANNERS.map(([src, href], i) => {
    const mobile = MOBILE_HEROES[i % MOBILE_HEROES.length];
    return `<a class="hero-slide" href="${href}"><picture>
      <source media="(max-width: 900px)" srcset="/assets/img/${mobile}">
      <img src="/assets/img/${src}" alt="Promoción Olímpica" ${i === 0 ? 'fetchpriority="high"' : 'loading="lazy"'}>
    </picture></a>`;
  }).join('');
  let i = 0;
  dots.innerHTML = BANNERS.map((_, n) => `<button type="button" data-dot="${n}" data-on="${n === 0 ? 1 : 0}" aria-label="Ir al banner ${n + 1}"></button>`).join('');
  const go = (n) => {
    i = (n + BANNERS.length) % BANNERS.length;
    track.scrollTo({ left: i * track.clientWidth, behavior: 'smooth' });
    $$('[data-dot]', carousel).forEach((d) => (d.dataset.on = Number(d.dataset.dot) === i ? '1' : '0'));
  };
  $('.hero-arrow.prev', carousel)?.addEventListener('click', () => go(i - 1));
  $('.hero-arrow.next', carousel)?.addEventListener('click', () => go(i + 1));
  dots.addEventListener('click', (e) => {
    const d = e.target.closest('[data-dot]');
    if (d) go(Number(d.dataset.dot));
  });
  let timer = setInterval(() => go(i + 1), 7000);
  carousel.addEventListener('mouseenter', () => clearInterval(timer));
  carousel.addEventListener('mouseleave', () => (timer = setInterval(() => go(i + 1), 7000)));
  track.addEventListener('scroll', debounce(() => {
    const n = Math.round(track.scrollLeft / track.clientWidth);
    if (n !== i) {
      i = n;
      $$('[data-dot]', carousel).forEach((d) => (d.dataset.on = Number(d.dataset.dot) === i ? '1' : '0'));
    }
  }, 120));
}

/* ------------------------------------------------------------------ rails */

function rail(host, items, { hot = false } = {}) {
  if (!host || !items || !items.length) return;
  host.innerHTML = items.map((c) => cardHtml(c, { hot })).join('');
  registerCards(items);
  const track = host;
  const wrap = track.closest('.rail-wrap');
  if (!wrap) return;
  const step = () => Math.max(240, track.clientWidth * 0.8);
  wrap.querySelector('.rail-btn.prev')?.addEventListener('click', () => track.scrollBy({ left: -step(), behavior: 'smooth' }));
  wrap.querySelector('.rail-btn.next')?.addEventListener('click', () => track.scrollBy({ left: step(), behavior: 'smooth' }));
}

rail($('[data-rail-ofertas]'), home?.ofertas, { hot: true });
rail($('[data-rail-populares]'), home?.populares);
rail($('[data-rail-electro]'), home?.electro);
rail($('[data-rail-flash]'), home?.flash, { hot: true });
rail($('[data-rail-mercado]'), (home?.ofertas || []).slice(20, 40).map((c) => ({ ...c, p: c.p })), {});
rail($('[data-rail-hogar]'), (home?.electro || []).slice(10, 30), {});

/* ------------------------------------------------------------- categories */

const tileHost = $('[data-catgrid]');
if (tileHost) {
  tileHost.innerHTML = TILES.map(
    ([img, label, href]) =>
      `<a class="cattile" href="${href}" aria-label="${escapeHtml(label)}">
        <img src="/assets/img/${img}" alt="${escapeHtml(label)}" loading="lazy">
      </a>`
  ).join('');
}

const bubbleHost = $('[data-bubbles]');
if (bubbleHost) {
  const picks = (home?.populares || home?.ofertas || []).slice(0, 10);
  if (picks.length) {
    bubbleHost.innerHTML = picks
      .map(
        (p) => `<a class="bubble" href="/producto/?id=${p.i}">
          <span class="b-img"><img src="${imgUrlFit(p.im, 220)}" alt="${escapeHtml(p.n)}" loading="lazy"></span>
          <span>${escapeHtml(p.n.length > 22 ? p.n.slice(0, 21) + '…' : p.n)}</span>
        </a>`
      )
      .join('');
  } else {
    bubbleHost.innerHTML = TILES.slice(0, 9)
      .map(
        ([img, label, href]) =>
          `<a class="bubble" href="${href}"><span class="b-img"><img src="/assets/img/${img}" alt="${escapeHtml(label)}" loading="lazy"></span><span>${escapeHtml(label)}</span></a>`
      )
      .join('');
  }
}

/* ---------------------------------------------------------------- teasers */

const soon = $('[data-promo-banner]');
if (soon) {
  soon.innerHTML = `<a href="/ofertas/"><img src="/assets/img/promo-05.jpg" alt="CyberNavidad Olímpica" loading="lazy" style="width:100%;border-radius:14px"></a>`;
}

const strips = $('[data-strips]');
if (strips) {
  strips.innerHTML = `
    <a href="/ofertas/"><img src="/assets/img/tile-wide-01.png" alt="Ofertas de temporada" loading="lazy"></a>
    <a href="/categoria/?id=6000000"><img src="/assets/img/tile-wide-02.png" alt="Ofertas en tecnología" loading="lazy"></a>`;
}

const appBlock = $('[data-app-block]');
if (appBlock) {
  appBlock.innerHTML = `
    <div style="display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:22px;align-items:center;background:#fff7e6;border:1px solid #ffe2b8;border-radius:16px;padding:22px">
      <div>
        <h3 style="font-size:22px;color:#8a4b00;margin-bottom:6px">Descarga nuestra app y recibe ofertas exclusivas</h3>
        <p style="color:#7a5a2a;font-size:13.5px">Entrega el mismo día, retiro en tienda y cupones solo para usuarios de la app.</p>
        <div class="app-badges" style="margin-top:12px">
          <img src="/assets/img/app-google-play.svg" alt="Google Play">
          <img src="/assets/img/app-apple.svg" alt="App Store">
        </div>
      </div>
      <img src="/assets/img/img-app.png" alt="App Olímpica" loading="lazy" style="max-height:180px;object-fit:contain;justify-self:center">
    </div>`;
}

/* -------------------------------------------------------------- countdown */

const deadline = promoDeadline();
startCountdown(() => deadline);

/* ---------------------------------------------------------- static banner */

const maxi = $('[data-maxi]');
if (maxi) {
  maxi.innerHTML = `<img src="/assets/img/strip-01.png" alt="Estacionamiento gratis y descuentos Olímpica" loading="eager">`;
}

const secondMaxi = $('[data-maxi-2]');
if (secondMaxi) {
  secondMaxi.innerHTML = `<img src="/assets/img/strip-02.png" alt="Descuentos con tarjeta Olímpica" loading="lazy">`;
}





