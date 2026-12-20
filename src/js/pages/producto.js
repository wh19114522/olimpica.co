/* Product detail page. */
import { $, $$, money, escapeHtml, unitPrice, discountPct, starsHtml, qs, readJson } from '../util.js';
import { loadProduct, loadCat } from '../data.js';
import { imgUrl, imgUrlFit, cardHtml, registerCards, toggleFavorite, favorites } from '../catalog.js';
import { addItem, setDelivery, getCart } from '../cart.js';
import { mountShell, mountCookieBar, toast, STATE } from '../shell.js';
import { trackViewContent, trackAddToCart } from '../analytics.js';

await mountShell();
mountCookieBar();

const id = qs('id');
const host = $('[data-pdp]');
const product = id ? await loadProduct(id).catch(() => null) : null;

if (!product) {
  host.innerHTML = `<div class="empty-state" style="padding:80px 20px">
    <h2>No encontramos este producto</h2>
    <p>Puede que ya no esté disponible. Explora nuestras ofertas.</p>
    <a class="btn btn-red" href="/ofertas/">Ver ofertas</a>
  </div>`;
} else {
  render(product);
}

function render(p) {
  document.title = `${p.n} | Olímpica`;
  const off = discountPct(p.p, p.l);
  const unit = unitPrice(p.n, p.p);
  const imgs = p.im.length ? p.im : [''];
  const asked = readJson('olimpica.phone.' + p.i, false);

  const trail = String(p.cp || '')
    .split('/')
    .filter(Boolean);

  const crumbs = trail
    .map((name, i) => (i === trail.length - 1 ? `<span>${escapeHtml(name)}</span>` : `<a href="/buscar/?q=${encodeURIComponent(name)}">${escapeHtml(name)}</a><span class="sep">›</span>`))
    .join('');

  host.innerHTML = `
  <nav class="breadcrumb">
    <a href="/">Inicio</a><span class="sep">›</span>${crumbs}<span class="sep">›</span><span>${escapeHtml(p.n.slice(0, 48))}</span>
  </nav>

  <div class="pdp">
    <div class="gallery">
      <div class="thumbs" data-thumbs>
        ${imgs
          .map(
            (src, i) =>
              `<button type="button" data-thumb="${i}" data-on="${i === 0 ? '1' : '0'}"><img src="${imgUrlFit(src, 160)}" alt="Vista ${i + 1}" loading="lazy"></button>`
          )
          .join('')}
      </div>
      <div class="stage">
        ${off ? `<span class="off">−${off}%</span>` : ''}
        <img data-stage src="${imgUrlFit(imgs[0], 900)}" alt="${escapeHtml(p.n)}" fetchpriority="high" width="700" height="700">
      </div>
    </div>

    <div class="pdp-info">
      <div class="brand">${escapeHtml(p.b || 'Olímpica')}</div>
      <h1>${escapeHtml(p.n)}</h1>
      ${unit ? `<div class="unit-price">${escapeHtml(unit)}</div>` : ''}
      <div class="rating-row" data-rating hidden></div>
      ${p.l > p.p ? `<div class="list">Antes: ${money(p.l)}</div>` : ''}
      <div class="price">${money(p.p)} <small>IVA incluido</small></div>
      ${p.pd && p.pd > Math.max(p.p, p.l) ? `<div style="font-size:12.5px;color:var(--muted)">Otros Medios de Pago <b style="color:var(--ink)">${money(p.pd)}</b></div>` : ''}
      <div class="ref">
        Referencia - SKU: <b>${escapeHtml(p.sku || p.i)}</b><br>
        Vendido por: <span class="seller"><a href="/">Olímpica</a></span>
      </div>
      <div class="stock" style="margin-top:12px;max-width:360px">
        ${
          p.q > 0
            ? `<div class="meter-label">${p.q < 20 ? `¡Quedan ${p.q} unidades!` : 'Disponible para entrega hoy'}</div>
               <div class="meter"><i style="width:${Math.min(100, Math.round((Math.min(p.q, 30) / 30) * 100))}%"></i></div>`
            : `<div class="meter-label" style="color:#8a8a8a">Agotado temporalmente</div>`
        }
      </div>

      <div class="qty-row">
        <div class="stepper">
          <button type="button" data-q="-1" aria-label="Menos">−</button>
          <input type="text" inputmode="numeric" value="1" data-qty aria-label="Cantidad">
          <button type="button" data-q="1" aria-label="Más">+</button>
        </div>
        <span style="font-size:12.5px;color:var(--muted)">Máximo ${Math.max(1, Math.min(p.q || 99, 99))} por compra</span>
      </div>

      <div class="pdp-actions">
        <button class="btn btn-red btn-lg" type="button" data-pdp-add ${p.q === 0 ? 'disabled style="opacity:.5"' : ''}>
          <img src="/assets/img/icon-cart.svg" alt="">Agregar al carrito
        </button>
        <div class="deliv-note">Opción de envío rápido en 15 minutos</div>
        <button class="btn btn-blue btn-lg" type="button" data-pdp-flash>Entrega 15 min · Flash</button>
        <button class="btn btn-ghost btn-lg" type="button" data-pdp-fav>${favorites().includes(p.i) ? '♥ En tu lista de favoritos' : '♡ Agregar a una lista de favoritos'}</button>
      </div>

      <div class="pdp-benefits">
        <div class="benefit"><b>Envío gratis</b>En todo el país, sin monto mínimo ni restricciones.</div>
        <div class="benefit"><b>Entrega hoy</b>Pide antes de las 4:00 p.m. en ${escapeHtml(STATE.city)}.</div>
        <div class="benefit"><b>Retiro en tienda</b>Listo en 2 horas, sin costo.</div>
      </div>
    </div>
  </div>

  <section class="specs" id="especificaciones">
    <h2 style="font-size:20px">Especificaciones</h2>
    <div class="spec-table">
      <div class="k">Referencia</div><div>${escapeHtml(p.sku || p.i)}</div>
      <div class="k">EAN</div><div>${escapeHtml(p.ean || '—')}</div>
      <div class="k">Categoría</div><div>${escapeHtml(trail.join(' / ') || '—')}</div>
      <div class="k">Unidad de medida</div><div>${escapeHtml(p.mu || 1)} ${escapeHtml(p.u || 'un')}</div>
      ${(p.sp || [])
        .filter(([k]) => !/_un$/i.test(k))
        .map(
          ([k, v]) =>
            `<div class="k">${escapeHtml(String(k).replace(/_/g, ' ').replace(/^./, (m) => m.toUpperCase()))}</div><div>${escapeHtml(v)}</div>`
        )
        .join('')}
    </div>
    ${p.d ? `<p style="margin-top:16px;font-size:14px;line-height:1.6;color:var(--body)">${escapeHtml(p.d)}</p>` : ''}
  </section>

  <section class="reviews" id="resenas" data-reviews hidden></section>

  <section class="section">
    <div class="section-head"><div><h2>Productos relacionados</h2><p>Otros productos que podrían interesarte</p></div></div>
    <div class="rail-wrap">
      <button class="rail-btn prev" type="button" aria-label="Anterior"><img src="/assets/img/icon-arrow-left.svg" alt=""></button>
      <div class="rail" data-related></div>
      <button class="rail-btn next" type="button" aria-label="Siguiente"><img src="/assets/img/icon-arrow.svg" alt=""></button>
    </div>
  </section>`;

  wire(p, { imgs });
  loadReviews(p);
  trackViewContent(p);
  loadRelated(p);
}

function wire(p, { imgs }) {
  const qty = $('[data-qty]');
  const maxQty = Math.max(1, Math.min(p.q || 99, 99));
  $$('[data-q]').forEach((b) =>
    b.addEventListener('click', () => {
      const v = Math.max(1, Math.min(maxQty, (Number(qty.value) || 1) + Number(b.dataset.q)));
      qty.value = v;
    })
  );
  qty?.addEventListener('change', () => {
    qty.value = Math.max(1, Math.min(maxQty, Number(qty.value) || 1));
  });

  const stage = $('[data-stage]');
  $$('[data-thumb]').forEach((b) =>
    b.addEventListener('click', () => {
      $$('[data-thumb]').forEach((x) => (x.dataset.on = '0'));
      b.dataset.on = '1';
      stage.src = imgUrlFit(imgs[Number(b.dataset.thumb)], 900);
    })
  );

  $('[data-pdp-add]')?.addEventListener('click', () => {
    const q = Number(qty.value) || 1;
    addItem({ id: p.i, name: p.n, brand: p.b, price: p.p, list: p.l, img: p.im[0], max: maxQty }, q);
    trackAddToCart({ id: p.i, name: p.n, price: p.p }, q);
    toast(`Agregado al carrito: ${q} × ${p.n.slice(0, 36)}`);
  });

  $('[data-pdp-flash]')?.addEventListener('click', () => {
    setDelivery('envio');
    toast('Entrega Flash seleccionada: llega en 15 minutos');
  });

  $('[data-pdp-fav]')?.addEventListener('click', (e) => {
    const on = toggleFavorite(p.i);
    e.currentTarget.textContent = on ? '♥ En tu lista de favoritos' : '♡ Agregar a una lista de favoritos';
    toast(on ? 'Agregado a favoritos' : 'Quitado de favoritos');
  });

}

/**
 * Evaluaciones REALES del producto (app vtex.reviews-and-ratings de olimpica.com).
 * Si el producto no tiene evaluaciones, no se muestra nada — igual que el original.
 */
async function loadReviews(p) {
  let data = null;
  try {
    const res = await fetch('/api/reviews?id=' + encodeURIComponent(p.i));
    data = await res.json();
  } catch {
    return;
  }
  const total = Number(data?.total) || 0;
  if (!total) return;

  const avg = Number(data.average) || 0;
  const stars = data.stars || {};
  const row = $('[data-rating]');
  if (row) {
    row.hidden = false;
    row.innerHTML = `${starsHtml(avg)}<b style="color:var(--ink)">${avg.toFixed(1)}</b>
      <a href="#resenas" style="color:var(--blue);text-decoration:underline">${total} evaluaciones</a>`;
  }

  const sec = $('[data-reviews]');
  if (!sec) return;
  const dist = [5, 4, 3, 2, 1].map((n) => [n, Number(stars[n]) || 0]);
  const max = Math.max(1, ...dist.map((d) => d[1]));
  sec.hidden = false;
  sec.innerHTML = `
    <h2 style="font-size:22px;margin-bottom:14px">Evaluaciones del producto</h2>
    <div class="rev-top">
      <div class="rev-score">
        <div class="big">${avg.toFixed(1)}</div>
        ${starsHtml(avg, 18)}
        <div class="of">${total} evaluaciones verificadas</div>
      </div>
      <div class="rev-bars">
        ${dist
          .map(
            ([n, c]) =>
              `<div class="rev-bar"><span>${n} ★</span><div class="meter"><i style="width:${Math.round((c / max) * 100)}%"></i></div><span>${c}</span></div>`
          )
          .join('')}
      </div>
    </div>
    <p style="color:var(--muted);font-size:13px">Las evaluaciones son las registradas por Olímpica para este producto.</p>`;
}
async function loadRelated(p) {
  const host = $('[data-related]');
  if (!host) return;
  const catId = p.nodeId || p.c;
  try {
    const data = await loadCat(catId);
    const items = (data?.items || []).filter((c) => c.i !== p.i).slice(0, 16);
    if (!items.length) {
      host.closest('.section')?.remove();
      return;
    }
    host.innerHTML = items.map((c) => cardHtml(c)).join('');
    registerCards(items);
    const wrap = host.closest('.rail-wrap');
    wrap.querySelector('.rail-btn.prev').addEventListener('click', () => host.scrollBy({ left: -740, behavior: 'smooth' }));
    wrap.querySelector('.rail-btn.next').addEventListener('click', () => host.scrollBy({ left: 740, behavior: 'smooth' }));
  } catch {
    host.closest('.section')?.remove();
  }
}




