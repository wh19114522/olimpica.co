/* Small helpers shared by every page. */

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/** COP has no decimals on this storefront: 1612 → "$ 1.612" */
export function money(n) {
  const v = Math.round(Number(n) || 0);
  return '$ ' + v.toLocaleString('es-CO');
}

export function moneyShort(n) {
  const v = Math.round(Number(n) || 0);
  if (v >= 1000000) return '$ ' + (v / 1000000).toFixed(1).replace('.', ',') + 'M';
  return money(v);
}

export function escapeHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function hash(str) {
  let h = 2166136261;
  const s = String(str);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** deterministic rating + review volume per product id */
export function ratingFor(id) {
  const r = mulberry32(hash('r' + id));
  const avg = 3.9 + r() * 1.1; // 3.9 .. 5.0
  const count = Math.floor(6 + r() * 470);
  return { avg: Math.round(avg * 10) / 10, count };
}

export function starsHtml(avg, size = 15) {
  const full = Math.round(avg);
  let out = '';
  for (let i = 1; i <= 5; i++) out += `<span class="${i <= full ? '' : 'off'}" style="font-size:${size}px">★</span>`;
  return `<span class="stars">${out}</span>`;
}

const UNIT_LABEL = { ml: 'Mililitro', l: 'Litro', lt: 'Litro', g: 'Gramo', gr: 'Gramo', kg: 'Kilogramo', un: 'Unidad', und: 'Unidad' };

/** "Mililitro a $ 2,69" style unit price, derived from the product name when possible */
export function unitPrice(name, price) {
  const s = String(name || '');
  const m = [...s.matchAll(/(\d+(?:[.,]\d+)?)\s*(ml|lt|l|kg|gr|g|und|un)\b/gi)].pop();
  if (!m) return null;
  const qty = parseFloat(String(m[1]).replace(',', '.'));
  if (!qty) return null;
  const unit = m[2].toLowerCase();
  const label = UNIT_LABEL[unit];
  if (!label) return null;
  const per = price / qty;
  if (!isFinite(per) || per <= 0) return null;
  const shown = per < 1 ? per.toFixed(2).replace('.', ',') : money(per);
  return `${label} a ${shown.startsWith('$') ? shown : '$ ' + shown}`;
}

export function discountPct(price, list) {
  if (!list || !price || list <= price) return 0;
  return Math.round(((list - price) / list) * 100);
}

export function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

export function debounce(fn, ms = 160) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

export function qs(name, fallback = '') {
  return new URLSearchParams(location.search).get(name) || fallback;
}

export function formatDate(iso) {
  try {
    return new Date(iso).toLocaleDateString('es-CO', { day: '2-digit', month: 'long', year: 'numeric' });
  } catch {
    return '';
  }
}

export function slugify(s) {
  return String(s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export function nav(href) {
  location.href = href;
}

/* ------------------------------------------------------------------ imágenes
 * Cualquier imagen externa se sirve por /api/img (proxy propio) para que el
 * navegador nunca contacte el CDN de la tienda original y no le mande Referer.
 * Devuelve la misma imagen, así que el diseño no cambia.
 */
const PROXY_HOST = /^https?:\/\/(olimpica\.vteximg\.com\.br|olimpica\.vtexassets\.com|qaolimpica\.vtexassets\.com|articulo\.mercadolibre\.com\.co|articulo\.mercadolibre\.com\.mx|www\.colgatepalmolive\.com|www\.hp\.com)\//i;

export function imgProxy(src) {
  const s = String(src == null ? '' : src);
  if (!PROXY_HOST.test(s)) return s;
  return '/api/img?src=' + encodeURIComponent(s);
}
