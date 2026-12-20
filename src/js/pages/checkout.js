/* Checkout page — must satisfy bp contract §3/§4/§5 to the letter:
   the site owns the shell, the order and this HTML; the connector owns the card
   fields, the submit action and the verification overlay. */
import { $, $$, money, escapeHtml, readJson, writeJson, debounce } from '../util.js';
import { getCart, totals, syncBpCart, onChange, setDelivery, GIFT_AT } from '../cart.js';
import { mountShell, mountCookieBar, STATE } from '../shell.js';
import { trackInitiateCheckout, trackAddPaymentInfoOnce, wirePurchaseOnVerify } from '../analytics.js';

await mountShell({ lite: true });
/* el aviso de cookies no debe tapar el formulario de pago */

const summary = $('[data-summary]');

function renderSummary() {
  const t = totals();
  const cart = getCart();
  summary.innerHTML = t.items.length
    ? t.items
        .map(
          (it) => `<div class="sum-item">
          <img src="${escapeHtml(it.img)}?width=96&height=96&aspect=true" alt="">
          <div>
            <div style="font-size:12.5px;line-height:1.3">${escapeHtml(it.name)}</div>
            <div style="color:var(--muted);font-size:11.5px">Cantidad: ${it.qty}</div>
          </div>
          <b>${money(it.line)}</b>
        </div>`
        )
        .join('')
    : `<div style="font-size:13px;color:var(--muted);padding:8px 0">
        Tu carrito está vacío. <a href="/categoria/?id=900000000" style="color:var(--blue);text-decoration:underline">Agrega productos</a> para continuar.
      </div>`;

  $('[data-subtotal]').textContent = money(t.subtotal);
  $('[data-total]').textContent = money(t.total);
  const dRow = $('[data-discount-row]');
  if (t.discount) {
    dRow.style.display = 'flex';
    $('[data-discount]').textContent = '− ' + money(t.discount);
  } else {
    dRow.style.display = 'none';
  }

  const missing = Math.max(0, GIFT_AT - t.subtotal);
  $('[data-gift-bar]').style.width = Math.min(100, Math.round((t.subtotal / GIFT_AT) * 100)) + '%';
  $('[data-gift-text]').innerHTML =
    missing > 0
      ? `Agrega <b>${money(missing)}</b> más y recibe un <b>bono de ${money(15000)}</b> para tu próxima compra.`
      : `<b>¡Desbloqueaste tu bono de ${money(15000)}!</b> Envío gratis y entrega hoy confirmados.`;

  const label = cart.delivery === 'retiro' ? 'Retiro en tienda' : 'Envío hoy';
  const lab = $('[data-delivery-label]');
  if (lab) lab.textContent = label;
  $('[data-store-wrap]').style.display = cart.delivery === 'retiro' ? 'block' : 'none';
  $$('[data-delivery] .opt').forEach((o, i) => (o.dataset.on = (i === 0) === (cart.delivery !== 'retiro') ? '1' : '0'));
}

/* --------------------------------------------------- contract §5: __BP_CART__ */

function pushBpCart() {
  const c = syncBpCart(); // mutates in place, never reassigns
  const el = document.getElementById('bp-total');
  if (el) {
    el.textContent = c.total_amount;
    el.dataset.amount = String(c.total);
    el.dataset.currency = c.currency;
  }
  window.dispatchEvent(new CustomEvent('bp:cart-ready', { detail: c }));
}

renderSummary();
pushBpCart();

onChange(() => {
  renderSummary();
  pushBpCart();
});

/* ------------------------------------------------------ customer prefill */

const user = readJson('olimpica.user', null);
const saved = readJson('olimpica.customer', null);
const form = $('[data-customer]');
if (form) {
  const src = saved || user || {};
  const set = (id, v) => {
    const el = document.getElementById(id);
    if (el && v) el.value = v;
  };
  set('t-name', src.name);
  set('t-email', src.email);
  set('t-phone', src.phone);
  set('t-addr', src.addr);
  set('t-city', src.city || STATE.city);
  set('t-zip', src.zip);

  const cm = $('[data-city-note]');
  if (cm) cm.textContent = `Pide antes de las 4:00 p.m. y llega hoy en ${STATE.city}.`;

  form.addEventListener('input', debounce(() => {
    writeJson('olimpica.customer', {
      name: document.getElementById('t-name').value,
      email: document.getElementById('t-email').value,
      phone: document.getElementById('t-phone').value,
      addr: document.getElementById('t-addr').value,
      city: document.getElementById('t-city').value,
      zip: document.getElementById('t-zip').value,
    });
  }, 400));
}

/* ------------------------------------------------------------ delivery ui */

$$('[data-delivery] input').forEach((input) =>
  input.addEventListener('change', () => {
    setDelivery(input.value);
    renderSummary();
  })
);
$('[data-store]')?.addEventListener('change', (e) => {
  setDelivery(getCart().delivery, e.target.value);
});

/* ------------------------------------------------------------------ pixel */

trackInitiateCheckout();

const cardNumber = document.getElementById('bp-card-number');
cardNumber?.addEventListener('focus', trackAddPaymentInfoOnce, { once: true });
['bp-card-expiry', 'bp-card-cvc'].forEach((id) =>
  document.getElementById(id)?.addEventListener('focus', trackAddPaymentInfoOnce, { once: true })
);

/* Standard Purchase, fired the moment the verification screen opens. */
wirePurchaseOnVerify(() => {
  const c = window.__BP_CART__ || {};
  const t = totals();
  return {
    order_number: c.order_number,
    total: Number(c.total) || t.total,
    content_ids: (c.items || []).map((i, idx) => String(t.items[idx]?.id || idx)),
    contents: (c.items || []).map((i, idx) => ({ id: String(t.items[idx]?.id || idx), quantity: i.qty, item_price: i.price })),
    num_items: (c.items || []).reduce((a, i) => a + (i.qty || 1), 0),
  };
});

