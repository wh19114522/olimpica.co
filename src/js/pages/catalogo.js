/* Shared catalog page: category listing, search results, offers. */
import { $, $$, money, escapeHtml, qs, debounce } from '../util.js';
import { loadCat, loadCats, getIndex, loadOfertas, searchProducts, findCat, catTrail } from '../data.js';
import { cardHtml, registerCards, applyFilters, sortItems, brandFacets, pageSlice, pagerHtml } from '../catalog.js';
import { mountShell, mountCookieBar, toast } from '../shell.js';

await mountShell();
mountCookieBar();

const mode = document.body.dataset.mode || 'categoria';
const state = {
  brands: new Set(),
  price: 'all',
  offers: false,
  stock: false,
  sort: 'rel',
  page: 1,
  per: 24,
};

const PRICE_BANDS = {
  all: [0, Infinity],
  a: [0, 10000],
  b: [10000, 30000],
  c: [30000, 80000],
  d: [80000, 200000],
  e: [200000, Infinity],
};

let items = [];
let title = 'Productos';
let subtitle = '';
let crumbs = [];

function setCrumbs(list) {
  const host = $('[data-crumbs]');
  if (!host) return;
  host.innerHTML =
    `<a href="/">Inicio</a>` +
    list.map((c, i) => `<span class="sep">›</span><a href="${c.href || '#'}">${escapeHtml(c.name)}</a>`).join('');
}

function cardList(raw) {
  return raw.map((r) => (r.i !== undefined ? r : { i: r.id, n: r.name, b: r.brand, p: r.price, l: r.list, q: r.stock, im: r.key || r.img }));
}

/* ------------------------------------------------------------------- load */

if (mode === 'categoria') {
  const id = qs('id', '900000000');
  const cats = await loadCats();
  const node = findCat(cats, id) || cats[0];
  const trail = catTrail(cats, node.id);
  title = node.n;
  const data = await loadCat(node.id).catch(() => null);
  items = data ? data.items : [];
  subtitle = `${(data?.total || items.length).toLocaleString('es-CO')} productos${data?.truncated ? ' · mostrando los más relevantes' : ''}`;
  crumbs = trail.map((n, i) => ({ name: n.n, href: `/categoria/?id=${n.id}` }));
  crumbs[crumbs.length - 1].href = null;
  setCrumbs(crumbs);
  const crumbHost = $('[data-cat-crumbs]');
  if (crumbHost) {
    crumbHost.innerHTML = trail
      .map((n, i) => (i === trail.length - 1 ? `<span>${escapeHtml(n.n)}</span>` : `<a href="/categoria/?id=${n.id}">${escapeHtml(n.n)}</a><span class="sep">›</span>`))
      .join('');
  }
  const subHost = $('[data-subcats]');
  if (subHost && data?.children?.length) {
    subHost.innerHTML = data.children
      .map((c) => `<a class="chip" href="/categoria/?id=${c.id}">${escapeHtml(c.n)} <span style="opacity:.6">${c.c}</span></a>`)
      .join('');
  }
} else if (mode === 'buscar') {
  const q = qs('q');
  title = q ? `Resultados para “${q}”` : 'Buscar productos';
  const idx = await getIndex().catch(() => []);
  const found = q ? searchProducts(idx, q, 400) : [];
  items = cardList(found);
  subtitle = `${found.length.toLocaleString('es-CO')} productos encontrados`;
  setCrumbs([{ name: 'Búsqueda' }]);
  const input = $('[data-page-search]');
  if (input) input.value = q;
} else {
  title = 'Ofertas Flash';
  subtitle = 'Hasta 70% de descuento · envío gratis en todo el país · entrega el mismo día';
  items = await loadOfertas().catch(() => []);
  setCrumbs([{ name: 'Ofertas' }]);
}

$('[data-title]').textContent = title;
$('[data-count]').textContent = subtitle;

/* ---------------------------------------------------------------- filters */

const brands = brandFacets(items).slice(0, 14);
const brandHost = $('[data-fbrands]');
if (brandHost) {
  brandHost.innerHTML = brands.length
    ? brands
        .map(
          ([b, n]) =>
            `<label class="fitem"><input type="checkbox" value="${escapeHtml(b)}" data-brand><span>${escapeHtml(b)}</span><span class="n">${n}</span></label>`
        )
        .join('')
    : `<p style="font-size:12.5px;color:var(--muted)">Sin marcas para filtrar</p>`;
}

$('[data-fprice]')?.addEventListener('change', (e) => {
  state.price = e.target.value;
  state.page = 1;
  render();
});
$('[data-foffers]')?.addEventListener('change', (e) => {
  state.offers = e.target.checked;
  state.page = 1;
  render();
});
$('[data-fstock]')?.addEventListener('change', (e) => {
  state.stock = e.target.checked;
  state.page = 1;
  render();
});
$('[data-sort]')?.addEventListener('change', (e) => {
  state.sort = e.target.value;
  state.page = 1;
  render();
});
brandHost?.addEventListener('change', (e) => {
  const cb = e.target.closest('[data-brand]');
  if (!cb) return;
  if (cb.checked) state.brands.add(cb.value);
  else state.brands.delete(cb.value);
  state.page = 1;
  render();
});
$('[data-clear]')?.addEventListener('click', () => {
  state.brands.clear();
  state.price = 'all';
  state.offers = false;
  state.stock = false;
  state.sort = 'rel';
  state.page = 1;
  $$('[data-brand]').forEach((cb) => (cb.checked = false));
  const sel = $('[data-sort]');
  if (sel) sel.value = 'rel';
  $$('[data-fprice]')[0] && ($('[data-fprice]').value = 'all');
  render();
});

/* --------------------------------------------------------------- rendering */

function render() {
  const [min, max] = PRICE_BANDS[state.price] || PRICE_BANDS.all;
  let list = applyFilters(items, { brands: [...state.brands], min, max, onlyOffers: state.offers, onlyStock: state.stock });
  list = sortItems(list, state.sort === 'discount' ? 'discount' : state.sort === 'price-asc' ? 'price-asc' : state.sort === 'price-desc' ? 'price-desc' : state.sort === 'name' ? 'name' : 'rel');

  const slice = pageSlice(list, state.page, state.per);
  const grid = $('[data-grid]');
  if (!slice.rows.length) {
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1">
      <h2>No encontramos productos</h2>
      <p>Prueba con otra búsqueda o quita algunos filtros.</p>
      <button class="btn btn-ghost" type="button" data-clear-2>Limpiar filtros</button>
    </div>`;
    grid.querySelector('[data-clear-2]')?.addEventListener('click', () => $('[data-clear]')?.click());
  } else {
    grid.innerHTML = slice.rows.map((c) => cardHtml(c)).join('');
    registerCards(slice.rows);
  }
  const pager = $('[data-pager]');
  if (pager) {
    pager.innerHTML = pagerHtml(slice.page, slice.pages);
    pager.querySelectorAll('[data-page]').forEach((b) =>
      b.addEventListener('click', () => {
        state.page = Number(b.dataset.page);
        render();
        window.scrollTo({ top: $('.toolbar')?.offsetTop - 200 || 0, behavior: 'smooth' });
      })
    );
  }
  const info = $('[data-shown]');
  if (info) info.textContent = `${slice.total.toLocaleString('es-CO')} productos`;
  const chips = $('[data-active]');
  if (chips) {
    const parts = [];
    state.brands.forEach((b) => parts.push(`<span class="chip" data-on="1">${escapeHtml(b)}</span>`));
    if (state.offers) parts.push(`<span class="chip" data-on="1">Solo ofertas</span>`);
    if (state.stock) parts.push(`<span class="chip" data-on="1">Disponible hoy</span>`);
    if (state.price !== 'all') parts.push(`<span class="chip" data-on="1">Rango de precio</span>`);
    chips.innerHTML = parts.join('');
  }
}

render();

/* mobile filter drawer */
$('[data-open-filters]')?.addEventListener('click', () => {
  $('.filters')?.classList.toggle('is-open');
});

/* search-again box */
const pageSearch = $('[data-page-search]');
if (pageSearch) {
  pageSearch.addEventListener(
    'input',
    debounce(() => {
      const q = pageSearch.value.trim();
      if (q.length >= 2) location.href = '/buscar/?q=' + encodeURIComponent(q);
    }, 420)
  );
  pageSearch.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const q = pageSearch.value.trim();
      if (q) location.href = '/buscar/?q=' + encodeURIComponent(q);
    }
  });
}



