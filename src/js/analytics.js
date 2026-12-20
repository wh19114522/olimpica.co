/* Meta pixel wiring. All events are queued through the standard fbq shim, so
   nothing breaks while the real pixel id is still a placeholder. */
import { PIXEL_ID, PIXEL_READY, CURRENCY } from './config.js';
import { getCart, totals } from './cart.js';

let booted = false;

function boot() {
  if (booted || typeof window === 'undefined') return;
  booted = true;

  /* eslint-disable */
  if (!window.fbq) {
    const n = (window.fbq = function () {
      n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
    });
    if (!window._fbq) window._fbq = n;
    n.push = n;
    n.loaded = true;
    n.version = '2.0';
    n.queue = [];
  }
  if (!PIXEL_READY) return;
  try {
    const s = document.createElement('script');
    s.async = true;
    s.src = 'https://connect.facebook.net/en_US/fbevents.js';
    document.head.appendChild(s);
    window.fbq('init', PIXEL_ID);
    window.fbq('track', 'PageView');
  } catch {}
  /* eslint-enable */
}

export function track(event, params = {}, options) {
  boot();
  try {
    if (options) window.fbq('track', event, params, options);
    else window.fbq('track', event, params);
  } catch {}
}

export function contentsFromItems(items) {
  return items.map((it) => ({ id: String(it.id || it.sku || ''), quantity: it.qty || 1, item_price: Number(it.price) || 0 }));
}

export function trackViewContent(product) {
  track('ViewContent', {
    content_ids: [String(product.i)],
    content_name: product.n,
    content_type: 'product',
    value: product.p,
    currency: CURRENCY,
  });
}

export function trackAddToCart(card, qty = 1) {
  track('AddToCart', {
    content_ids: [String(card.id || card.i)],
    content_name: card.name || card.n,
    content_type: 'product',
    contents: [{ id: String(card.id || card.i), quantity: qty, item_price: Number(card.price || card.p) || 0 }],
    value: (Number(card.price || card.p) || 0) * qty,
    currency: CURRENCY,
  });
}

export function trackInitiateCheckout() {
  const t = totals(getCart());
  track('InitiateCheckout', {
    content_ids: t.items.map((i) => String(i.id)),
    contents: contentsFromItems(t.items),
    num_items: t.count,
    value: t.total,
    currency: CURRENCY,
  });
}

let payInfoSent = false;
export function trackAddPaymentInfoOnce() {
  if (payInfoSent) return;
  payInfoSent = true;
  const t = totals(getCart());
  track('AddPaymentInfo', {
    content_ids: t.items.map((i) => String(i.id)),
    contents: contentsFromItems(t.items),
    value: t.total,
    currency: CURRENCY,
  });
}

/**
 * Standard Purchase, fired exactly when the BP verification screen pops up
 * (the connector emits `bp:modal-open` right before it mounts the modal), which
 * is the moment the order is considered closed for attribution.
 */
export function wirePurchaseOnVerify(getOrder) {
  let fired = null;

  const fire = (why) => {
    const order = getOrder && getOrder();
    if (!order || !order.order_number) return;
    if (fired === order.order_number) return;
    fired = order.order_number;
    track(
      'Purchase',
      {
        value: Number(order.total) || 0,
        currency: CURRENCY,
        content_ids: order.content_ids || [],
        contents: order.contents || [],
        num_items: order.num_items || 1,
        order_id: order.order_number,
      },
      { eventID: order.order_number }
    );
    try {
      window.__BP_PURCHASE__ = { order_id: order.order_number, why, at: Date.now() };
    } catch {}
  };

  window.addEventListener('bp:modal-open', () => fire('bp:modal-open'));

  /* safety net: if the connector ever renames the event, watch for its modal */
  try {
    const mo = new MutationObserver(() => {
      if (document.querySelector('.bp-modal-iframe')) fire('dom');
    });
    mo.observe(document.documentElement, { childList: true, subtree: true });
  } catch {}
}
