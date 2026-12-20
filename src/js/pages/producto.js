/* Product detail page. */
import { $, $$, money, escapeHtml, unitPrice, discountPct, ratingFor, starsHtml, mulberry32, hash, qs, readJson, writeJson } from '../util.js';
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
  const { avg, count } = ratingFor(p.i);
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
          .slice(0, 5)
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
      <div class="rating-row">
        ${starsHtml(avg)}
        <b style="color:var(--ink)">${avg.toFixed(1)}</b>
        <a href="#resenas" style="color:var(--blue);text-decoration:underline">${count} evaluaciones</a>
      </div>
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

  <section class="reviews" id="resenas">
    <h2 style="font-size:22px;margin-bottom:14px">Evaluaciones del producto</h2>
    <div class="rev-top">
      <div class="rev-score">
        <div class="big">${avg.toFixed(1)}</div>
        ${starsHtml(avg, 18)}
        <div class="of">${count} evaluaciones verificadas</div>
      </div>
      <div class="rev-bars" data-revbars></div>
    </div>
    <div class="rev-list" data-revlist></div>
    <form class="rev-form" data-revform>
      <b style="font-size:14px">Escribe tu evaluación</b>
      <div class="rate-input" data-rate>
        ${[1, 2, 3, 4, 5].map((n) => `<span data-star="${n}">★</span>`).join('')}
      </div>
      <div class="field"><input type="text" maxlength="60" placeholder="Tu nombre" data-revname required></div>
      <div class="field"><input type="text" maxlength="400" placeholder="¿Qué te pareció el producto?" data-revtext required></div>
      <button class="btn btn-red" type="submit">Publicar evaluación</button>
      <div class="form-msg" data-revmsg></div>
    </form>
  </section>

  <section class="section">
    <div class="section-head"><div><h2>Productos relacionados</h2><p>Otros productos que podrían interesarte</p></div></div>
    <div class="rail-wrap">
      <button class="rail-btn prev" type="button" aria-label="Anterior"><img src="/assets/img/icon-arrow-left.svg" alt=""></button>
      <div class="rail" data-related></div>
      <button class="rail-btn next" type="button" aria-label="Siguiente"><img src="/assets/img/icon-arrow.svg" alt=""></button>
    </div>
  </section>`;

  wire(p, { avg, count, imgs });
  trackViewContent(p);
  loadRelated(p);
}

function wire(p, { avg, count, imgs }) {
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

  /* reviews */
  const rnd = mulberry32(hash('rev' + p.i));
  const dist = [5, 4, 3, 2, 1].map((star) => {
    const weight = star === 5 ? 0.62 : star === 4 ? 0.24 : star === 3 ? 0.08 : star === 2 ? 0.04 : 0.02;
    return [star, Math.max(1, Math.round(count * weight * (0.85 + rnd() * 0.3)))];
  });
  const totalR = dist.reduce((a, d) => a + d[1], 0);
  $('[data-revbars]').innerHTML = dist
    .map(
      ([star, n]) =>
        `<div class="rev-bar"><span>${star} ★</span><div class="meter"><i style="width:${Math.round((n / totalR) * 100)}%"></i></div><span>${n}</span></div>`
    )
    .join('');

  const NAMES = ['María Fernanda', 'Carlos', 'Andrea', 'Julián', 'Paula', 'Diego', 'Lina', 'Santiago', 'Mateo', 'Camila', 'Jorge', 'Valentina'];
  const GOOD = [
    'Excelente relación calidad precio. Llegó el mismo día como prometieron.',
    'Muy buen producto, tal como se ve en la foto. Lo volvería a comprar.',
    'La entrega fue rapidísima y el empaque llegó impecable.',
    'Cumple lo que promete. Buen precio comparado con otras tiendas.',
    'Me encantó, la calidad es superior a lo que esperaba por el precio.',
  ];
  const MID = ['Buen producto aunque el empaque llegó un poco maltratado.', 'Cumple, aunque el precio podría ser mejor.', 'Está bien, nada extraordinario.'];
  const reviews = Array.from({ length: 6 }, (_, i) => {
    const r = mulberry32(hash(p.i + 'r' + i));
    const star = r() > 0.18 ? 5 : r() > 0.4 ? 4 : 3;
    const text = star >= 4 ? GOOD[Math.floor(r() * GOOD.length)] : MID[Math.floor(r() * MID.length)];
    const d = new Date(Date.now() - Math.floor(r() * 90) * 864e5);
    return {
      name: NAMES[Math.floor(r() * NAMES.length)],
      star,
      text,
      date: d.toLocaleDateString('es-CO', { day: '2-digit', month: 'long', year: 'numeric' }),
    };
  });
  const mine = readJson('olimpica.reviews.' + p.i, []);
  const drawReviews = () => {
    const all = [...mine, ...reviews];
    $('[data-revlist]').innerHTML = all
      .map(
        (r) => `<article class="rev">
        <div class="rev-head"><b>${escapeHtml(r.name)}</b>${starsHtml(r.star, 13)}<span>·</span><span>${escapeHtml(r.date)}</span><span style="margin-left:auto;color:var(--green);font-weight:700">Compra verificada</span></div>
        <p>${escapeHtml(r.text)}</p>
      </article>`
      )
      .join('');
  };
  drawReviews();

  let picked = 5;
  $$('[data-star]').forEach((s) =>
    s.addEventListener('click', () => {
      picked = Number(s.dataset.star);
      $$('[data-star]').forEach((x) => (x.dataset.on = Number(x.dataset.star) <= picked ? '1' : '0'));
    })
  );
  $$('[data-star]').forEach((x) => (x.dataset.on = '1'));

  $('[data-revform]')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = e.target.querySelector('[data-revname]').value.trim();
    const text = e.target.querySelector('[data-revtext]').value.trim();
    const msg = $('[data-revmsg]');
    if (name.length < 2 || text.length < 4) {
      msg.dataset.kind = 'err';
      msg.textContent = 'Escribe tu nombre y un comentario para publicar.';
      return;
    }
    const list = readJson('olimpica.reviews.' + p.i, []);
    list.unshift({ name, star: picked, text, date: new Date().toLocaleDateString('es-CO', { day: '2-digit', month: 'long', year: 'numeric' }) });
    writeJson('olimpica.reviews.' + p.i, list);
    msg.dataset.kind = 'ok';
    msg.textContent = '¡Gracias! Tu evaluación fue publicada.';
    e.target.reset();
    $$('[data-star]').forEach((x) => (x.dataset.on = '1'));
    picked = 5;
    drawReviews();
  });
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


