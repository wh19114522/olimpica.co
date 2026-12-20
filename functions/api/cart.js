/**
 * GET /api/cart — checkout contract §5.2 (safety net for the connector).
 *
 * The live cart lives in the browser (localStorage + a compact `bp_cart`
 * cookie). When the cookie is present we echo the exact same structure the
 * page puts in `window.__BP_CART__`; otherwise we answer with the empty draft
 * skeleton so an early connector mount degrades instead of failing.
 */

const CORS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'access-control-allow-origin': '*',
};

const EMPTY = {
  order_number: '',
  currency: 'COP',
  total: 0,
  total_amount: '$ 0',
  items: [],
  locale: 'es-CO',
};

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: CORS });

export function readCartCookie(request) {
  const raw = request.headers.get('cookie') || '';
  const hit = /(?:^|;\s*)bp_cart=([^;]+)/.exec(raw);
  if (!hit) return null;
  try {
    const c = JSON.parse(decodeURIComponent(hit[1]));
    if (!c || typeof c !== 'object' || !Array.isArray(c.items)) return null;
    const total = Number(c.total) || 0;
    return {
      order_number: String(c.order_number || ''),
      currency: 'COP',
      total,
      total_amount: String(c.total_amount || ''),
      items: c.items.map((it) => ({ name: String(it.name || ''), qty: Number(it.qty) || 1, price: Number(it.price) || 0 })),
      locale: 'es-CO',
    };
  } catch {
    return null;
  }
}

export const onRequestGet = async ({ request }) => json(readCartCookie(request) || EMPTY);

export const onRequestOptions = async () =>
  new Response(null, { status: 204, headers: { ...CORS, 'access-control-allow-methods': 'GET,OPTIONS' } });
