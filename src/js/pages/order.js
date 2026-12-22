/* Order success page: /order/<order_number> */
import { $, money, escapeHtml, readJson, writeJson, formatDate, imgProxy } from '../util.js';
import { getCart, totals, clearCart } from '../cart.js';
import { mountShell, mountCookieBar, STATE } from '../shell.js';

await mountShell();
mountCookieBar();

const number = decodeURIComponent(location.pathname.replace(/^\/order\/?/, '').replace(/\/$/, '')) || '';

const host = $('[data-order]');
const t = totals();
const cart = getCart();

/* snapshot the cart as a placed order, then empty the live cart */
let placed = null;
if (t.items.length) {
  placed = {
    order: number || t.order,
    total: t.total,
    subtotal: t.subtotal,
    discount: t.discount,
    items: t.items.map((i) => ({ id: i.id, name: i.name, price: i.price, qty: i.qty, img: i.img })),
    delivery: cart.delivery,
    store: cart.store,
    city: STATE.city,
    at: new Date().toISOString(),
  };
  const orders = readJson('olimpica.orders', []);
  if (!orders.some((o) => o.order === placed.order)) orders.unshift(placed);
  writeJson('olimpica.orders', orders.slice(0, 30));
  clearCart(true);
}

const order = placed || readJson('olimpica.orders', []).find((o) => o.order === number) || null;
const eta = new Date(Date.now() + 864e5).toLocaleDateString('es-CO', { weekday: 'long', day: '2-digit', month: 'long' });

host.innerHTML = `
  <section class="order-hero">
    <div class="order-check">✓</div>
    <h1>¡Gracias por tu compra!</h1>
    <p>Tu pedido <b style="color:var(--ink)">${escapeHtml(number || order?.order || '—')}</b> fue confirmado.</p>
    <p style="margin-top:6px">Recibirás la confirmación en tu correo. ${order?.delivery === 'retiro' ? 'Te avisaremos cuando esté listo para retirar.' : `Llega el <b>${eta}</b> entre 8:00 a.m. y 6:00 p.m.`}</p>
  </section>

  <div class="order-grid">
    <div class="card-box">
      <h2>Resumen del pedido</h2>
      ${
        order
          ? `<div class="sum-items" style="max-height:none">
              ${order.items
                .map(
                  (it) => `<div class="sum-item">
                  <img src="${escapeHtml(imgProxy(`${it.img}?width=96&height=96&aspect=true`))}" alt="">
                  <div><div style="font-size:12.5px;line-height:1.3">${escapeHtml(it.name)}</div>
                  <div style="color:var(--muted);font-size:11.5px">Cantidad: ${it.qty}</div></div>
                  <b>${money(it.price * it.qty)}</b>
                </div>`
                )
                .join('')}
            </div>
            <div style="border-top:1px solid var(--line);margin-top:14px;padding-top:10px">
              <div class="summary-row"><span>Subtotal</span><b>${money(order.subtotal)}</b></div>
              ${order.discount ? `<div class="summary-row" style="color:var(--green)"><span>Descuento</span><b>− ${money(order.discount)}</b></div>` : ''}
              <div class="summary-row"><span>Envío</span><b style="color:var(--green)">Gratis</b></div>
              <div class="summary-row grand"><span>Total pagado</span><span>${money(order.total)}</span></div>
            </div>`
          : `<p style="color:var(--muted);font-size:13.5px">El detalle del pedido ya no está disponible en este navegador, pero tu compra fue registrada con el número <b>${escapeHtml(number || '—')}</b>.</p>`
      }
    </div>

    <div class="card-box">
      <h2>Entrega</h2>
      <div class="kv" style="grid-template-columns:120px 1fr">
        <div class="k">Método</div><div>${order?.delivery === 'retiro' ? 'Retiro en tienda' : 'Envío a domicilio'}</div>
        <div class="k">Ciudad</div><div>${escapeHtml(order?.city || STATE.city)}</div>
        <div class="k">${order?.delivery === 'retiro' ? 'Tienda' : 'Llega'}</div><div>${order?.delivery === 'retiro' ? escapeHtml(order.store || 'Olímpica Barranquilla 72') : escapeHtml(eta)}</div>
        <div class="k">Costo</div><div style="color:var(--green);font-weight:700">Gratis</div>
        <div class="k">Fecha</div><div>${escapeHtml(formatDate(order?.at || new Date().toISOString()))}</div>
      </div>
      <a class="btn btn-red btn-block" href="/categoria/?id=900000000" style="margin-top:16px">Seguir comprando</a>
      <a class="btn btn-ghost btn-block" href="/cuenta/" style="margin-top:8px">Ver mis pedidos</a>
    </div>
  </div>`;

