/* Cart state: localStorage + a compact `bp_cart` cookie for /api/cart. */

const KEY = 'olimpica.cart.v1';
const COOKIE = 'bp_cart';
export const FREE_SHIP = 0; // envío gratis siempre
export const GIFT_AT = 90000; // bono de mercado

const listeners = new Set();

function newOrderNumber() {
  const d = new Date();
  const stamp =
    d.getFullYear().toString().slice(2) +
    String(d.getMonth() + 1).padStart(2, '0') +
    String(d.getDate()).padStart(2, '0');
  const rnd = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `OL-${stamp}-${rnd}`;
}

const blank = () => ({ order: newOrderNumber(), items: [], delivery: 'envio', store: null, coupon: '' });

let state = load();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return blank();
    const s = JSON.parse(raw);
    if (!s || !Array.isArray(s.items)) return blank();
    if (!s.order) s.order = newOrderNumber();
    return s;
  } catch {
    return blank();
  }
}

function cookieValue() {
  const { order, items, total } = totals(state);
  const payload = {
    order_number: order,
    total,
    total_amount: money(total),
    items: items.map((it) => ({ name: it.name, qty: it.qty, price: it.price })),
  };
  return encodeURIComponent(JSON.stringify(payload));
}

function money(n) {
  return '$ ' + Math.round(Number(n) || 0).toLocaleString('es-CO');
}

export function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {}
  try {
    const v = cookieValue();
    if (v.length < 3800) {
      document.cookie = `${COOKIE}=${v}; path=/; max-age=${60 * 60 * 24 * 7}; SameSite=Lax`;
    }
  } catch {}
  listeners.forEach((fn) => {
    try {
      fn(state);
    } catch (e) {
      console.error(e);
    }
  });
  window.dispatchEvent(new CustomEvent('cart:change', { detail: totals(state) }));
}

export function onChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getCart() {
  return state;
}

export function totals(s = state) {
  const items = s.items.map((it) => ({ ...it, line: it.price * it.qty }));
  const subtotal = items.reduce((a, it) => a + it.line, 0);
  const discount = s.coupon === 'NAVIDAD10' ? Math.round(subtotal * 0.1) : 0;
  const shipping = 0;
  const total = Math.max(0, subtotal - discount + shipping);
  return { order: s.order, items, subtotal, discount, shipping, total, count: items.reduce((a, it) => a + it.qty, 0) };
}

export function addItem(card, qty = 1) {
  const id = String(card.id || card.i);
  const max = Number(card.max ?? card.q ?? 99) || 99;
  const found = state.items.find((it) => it.id === id);
  if (found) {
    found.qty = Math.min(max, found.qty + qty);
  } else {
    state.items.push({
      id,
      name: card.name || card.n || '',
      brand: card.brand || card.b || '',
      price: Number(card.price ?? card.p ?? 0),
      list: Number(card.list ?? card.l ?? 0),
      img: card.img || card.im || '',
      unit: card.unit || card.u || 'un',
      max,
      qty: Math.max(1, qty),
    });
  }
  persist();
}

export function setQty(id, qty) {
  const it = state.items.find((x) => x.id === String(id));
  if (!it) return;
  const q = Math.max(1, Math.min(it.max || 99, Number(qty) || 1));
  it.qty = q;
  persist();
}

export function removeItem(id) {
  state.items = state.items.filter((x) => x.id !== String(id));
  persist();
}

export function setDelivery(mode, store) {
  state.delivery = mode;
  if (store !== undefined) state.store = store;
  persist();
}

export function setCoupon(code) {
  state.coupon = String(code || '').trim().toUpperCase();
  persist();
  return state.coupon === 'NAVIDAD10';
}

export function clearCart(keepOrder = false) {
  const order = keepOrder ? state.order : newOrderNumber();
  state = { ...blank(), order };
  persist();
}

export function orderNumber() {
  return state.order;
}

/** sets window.__BP_CART__ in place (contract §5.1 must mutate, never reassign) */
export function syncBpCart() {
  const t = totals();
  const c = (window.__BP_CART__ = window.__BP_CART__ || {});
  c.order_number = t.order;
  c.currency = 'COP';
  c.total = t.total;
  c.total_amount = money(t.total);
  c.items = t.items.map((it) => ({ name: it.name, qty: it.qty, price: it.price }));
  c.locale = document.documentElement.lang || 'es-CO';
  return c;
}
