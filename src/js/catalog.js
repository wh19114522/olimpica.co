/* Product card rendering + shared catalog behaviours. */
import { $, $$, money, escapeHtml, unitPrice, discountPct, readJson, writeJson, imgProxy } from './util.js';
import { addItem, totals } from './cart.js';
import { trackAddToCart } from './analytics.js';
import { toast } from './shell.js';

const IMG = 'https://olimpica.vtexassets.com/arquivos/ids/';
const registry = new Map();

export function imgUrl(src, w = 300) {
  if (!src) return '/assets/img/grid-ofertas.png';
  const base = String(src).startsWith('http') ? String(src) : IMG + String(src);
  return imgProxy(base + (base.includes('?') ? '&' : '?') + `width=${Math.round(w)}&height=${Math.round(w)}&aspect=true`);
}

/** product photos need the full frame (no crop), so cards use width only */
export function imgUrlFit(src, w = 480) {
  if (!src) return '/assets/img/grid-ofertas.png';
  const base = String(src).startsWith('http') ? String(src) : IMG + String(src);
  return imgProxy(base + (base.includes('?') ? '&' : '?') + `width=${Math.round(w)}`);
}

export function normalizeCard(raw) {
  if (!raw) return null;
  if (raw.i !== undefined) {
    return {
      id: String(raw.i),
      name: raw.n,
      brand: raw.b,
      price: raw.p,
      list: raw.l,
      stock: raw.q,
      img: raw.im,
      catId: raw.c,
    };
  }
  return {
    id: String(raw.id),
    name: raw.name,
    brand: raw.brand,
    price: raw.price,
    list: raw.list,
    stock: raw.stock ?? 99,
    img: raw.key || raw.img,
    catId: raw.cat,
  };
}

export function cardHtml(raw, { hot = false, compact = false } = {}) {
  const c = normalizeCard(raw);
  if (!c) return '';
  registry.set(c.id, c);
  const off = discountPct(c.price, c.list);
  const unit = unitPrice(c.name, c.price);
  const out = c.stock === 0;
  const few = c.stock > 0 && c.stock < 12;
  const fav = favorites().includes(c.id);

  return `
  <article class="pcard${hot ? ' hot' : ''}">
    <a class="ph" href="/producto/?id=${c.id}" aria-label="${escapeHtml(c.name)}">
      <img src="${imgUrlFit(c.img, 420)}" alt="${escapeHtml(c.name)}" loading="lazy" width="420" height="420">
      ${off ? `<span class="off">−${off}%</span>` : ''}
    </a>
    <button class="fav" type="button" data-fav="${c.id}" data-on="${fav ? '1' : '0'}" aria-label="Agregar a favoritos">
      <img src="/assets/img/icon-wishlist.svg" alt="">
    </button>
    <div class="body">
      <span class="brand">${escapeHtml(c.brand || 'Olímpica')}</span>
      <a class="name" href="/producto/?id=${c.id}">${escapeHtml(c.name)}</a>
      <span class="unit-price">${unit ? escapeHtml(unit) : '&nbsp;'}</span>
      <span class="list">${c.list > c.price ? money(c.list) : ''}</span>
      <span class="price">${money(c.price)}</span>
      <div class="stock">${
        few
          ? `<div class="meter-label">¡Quedan ${c.stock} unidades!</div><div class="meter"><i style="width:${Math.min(100, Math.round((c.stock / 12) * 100))}%"></i></div>`
          : out
          ? `<div class="meter-label" style="color:#8a8a8a">Agotado temporalmente</div>`
          : ''
      }</div>
      <span class="free-ship"><img src="/assets/img/icon-shipping.svg" alt="">Envío gratis · llega hoy</span>
      <button class="add" type="button" data-add="${c.id}" ${out ? 'disabled style="opacity:.5"' : ''}>
        <img src="/assets/img/icon-cart.svg" alt="">Agregar
      </button>
    </div>
  </article>`;
}

export function gridHtml(list, opts = {}) {
  return list.map((c) => cardHtml(c, opts)).join('');
}

/* ------------------------------------------------------------- favourites */

const FAV_KEY = 'olimpica.favs';
export function favorites() {
  return readJson(FAV_KEY, []);
}
export function toggleFavorite(id) {
  const list = favorites();
  const i = list.indexOf(String(id));
  if (i === -1) list.push(String(id));
  else list.splice(i, 1);
  writeJson(FAV_KEY, list);
  return list.includes(String(id));
}

/* ------------------------------------------------------------ add to cart */

export function registerCards(list) {
  list.forEach((raw) => {
    const c = normalizeCard(raw);
    if (c) registry.set(c.id, c);
  });
}

document.addEventListener('click', (e) => {
  const favBtn = e.target.closest('[data-fav]');
  if (favBtn) {
    e.preventDefault();
    const on = toggleFavorite(favBtn.dataset.fav);
    favBtn.dataset.on = on ? '1' : '0';
    toast(on ? 'Agregado a favoritos' : 'Eliminado de favoritos', 'icon-wishlist.svg');
    return;
  }

  const btn = e.target.closest('[data-add]');
  if (!btn) return;
  e.preventDefault();
  const id = btn.dataset.add;
  const card = registry.get(id);
  if (!card) return;
  addItem(card, 1);
  const t = totals();
  trackAddToCart(card, 1);
  toast(`Agregado: ${card.name.slice(0, 42)}${card.name.length > 42 ? '…' : ''} · ${money(t.total)}`);
});

/* ------------------------------------------------------- filters & sorting */

export function applyFilters(items, { brands = [], min = 0, max = Infinity, onlyOffers = false, onlyStock = false }) {
  return items.filter((raw) => {
    const c = normalizeCard(raw);
    if (!c) return false;
    if (brands.length && !brands.includes(c.brand)) return false;
    if (c.price < min || c.price > max) return false;
    if (onlyOffers && !(c.list > c.price)) return false;
    if (onlyStock && !(c.stock > 0)) return false;
    return true;
  });
}

export function sortItems(items, mode) {
  const arr = items.slice();
  const price = (x) => normalizeCard(x).price;
  switch (mode) {
    case 'price-asc':
      return arr.sort((a, b) => price(a) - price(b));
    case 'price-desc':
      return arr.sort((a, b) => price(b) - price(a));
    case 'discount':
      return arr.sort((a, b) => {
        const A = normalizeCard(a);
        const B = normalizeCard(b);
        return discountPct(B.price, B.list) - discountPct(A.price, A.list);
      });
    case 'name':
      return arr.sort((a, b) => String(normalizeCard(a).name).localeCompare(String(normalizeCard(b).name), 'es'));
    default:
      return arr;
  }
}

export function brandFacets(items) {
  const map = new Map();
  for (const raw of items) {
    const c = normalizeCard(raw);
    if (!c.brand) continue;
    map.set(c.brand, (map.get(c.brand) || 0) + 1);
  }
  return [...map.entries()].sort((a, b) => b[1] - a[1]);
}

export function pageSlice(items, page, per = 24) {
  const total = items.length;
  const pages = Math.max(1, Math.ceil(total / per));
  const p = Math.min(Math.max(1, page), pages);
  return { rows: items.slice((p - 1) * per, p * per), page: p, pages, total };
}

export function pagerHtml(page, pages, makeHref) {
  if (pages <= 1) return '';
  const out = [];
  const btn = (label, p, on = false, disabled = false) =>
    `<button type="button" data-page="${p}" ${on ? 'data-on="1"' : ''} ${disabled ? 'disabled' : ''}>${label}</button>`;
  out.push(`<button type="button" data-page="${page - 1}" ${page === 1 ? 'disabled' : ''}>‹</button>`);
  const win = [];
  for (let i = 1; i <= pages; i++) {
    if (i === 1 || i === pages || Math.abs(i - page) <= 1) win.push(i);
  }
  let last = 0;
  for (const i of win) {
    if (last && i - last > 1) out.push('<span style="color:#999">…</span>');
    out.push(btn(i, i, i === page));
    last = i;
  }
  out.push(`<button type="button" data-page="${page + 1}" ${page === pages ? 'disabled' : ''}>›</button>`);
  return out.join('');
}

export function setQueryParam(key, value) {
  const url = new URL(location.href);
  if (value == null || value === '') url.searchParams.delete(key);
  else url.searchParams.set(key, value);
  history.replaceState(null, '', url.pathname + url.search);
}


