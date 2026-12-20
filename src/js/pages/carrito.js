/* Cart page. */
import { $, $$, money, escapeHtml } from '../util.js';
import { getCart, totals, setQty, removeItem, setDelivery, setCoupon, onChange, GIFT_AT } from '../cart.js';
import { mountShell, mountCookieBar, toast, STATE } from '../shell.js';

await mountShell();
mountCookieBar();

const STORES = [
  ['Olímpica Barranquilla 72', 'Cra. 72 # 76-30, Barranquilla'],
  ['Olímpica Alto Prado', 'Cra. 52 # 78-20, Barranquilla'],
  ['Olímpica Villa Santos', 'Cra. 51B # 98-40, Barranquilla'],
  ['Olímpica Buenavista', 'Cra. 53 # 99-60, Barranquilla'],
  ['Olímpica Miramar', 'Cra. 46 # 76-120, Barranquilla'],
];

const host = $('[data-cart]');
render();
onChange(render);

function render() {
  const t = totals(getCart());
  const cart = getCart();
  if (!t.items.length) {
    host.innerHTML = `<div class="empty-state">
      <h2>Tu carrito está vacío</h2>
      <p>Encuentra mercado, electrodomésticos y más con envío gratis y entrega el mismo día.</p>
      <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
        <a class="btn btn-red" href="/categoria/?id=900000000">Ir al supermercado</a>
        <a class="btn btn-ghost" href="/ofertas/">Ver ofertas</a>
      </div>
    </div>`;
    return;
  }

  const missing = Math.max(0, GIFT_AT - t.subtotal);
  const pct = Math.min(100, Math.round((t.subtotal / GIFT_AT) * 100));

  host.innerHTML = `
  <div class="page-head">
    <div><h1>Mi carrito</h1><div class="count">${t.count} producto(s) · envío gratis</div></div>
    <a class="more" href="/categoria/?id=900000000" style="color:var(--blue);font-weight:700">Seguir comprando ›</a>
  </div>
  <div class="cart-layout">
    <div>
      <div class="card-box">
        <div class="freeship" style="margin-bottom:12px">
          <div class="meter"><i style="width:${pct}%"></i></div>
          <div>${missing > 0 ? `Agrega <b>${money(missing)}</b> más y recibe un <b>bono de ${money(15000)}</b> para tu próximo mercado.` : `<b>¡Desbloqueaste tu bono de ${money(15000)}!</b> Se aplica automáticamente en tu próxima compra.`}</div>
        </div>
        ${t.items
          .map(
            (it) => `<div class="citem" style="grid-template-columns:84px minmax(0,1fr) auto">
            <img src="${escapeHtml(it.img)}?width=168&height=168&aspect=true" alt="">
            <div>
              <div class="cn" style="font-size:14px">${escapeHtml(it.name)}</div>
              <div style="font-size:12px;color:var(--muted);margin-top:2px">${escapeHtml(it.brand || 'Olímpica')}</div>
              <div class="cp">${money(it.price)}</div>
              <div class="cq">
                <button type="button" data-dec="${it.id}">−</button><b>${it.qty}</b><button type="button" data-inc="${it.id}">+</button>
                <span class="rm" role="button" tabindex="0" data-rm="${it.id}">Eliminar</span>
              </div>
            </div>
            <div style="text-align:right;font-weight:800">${money(it.line)}</div>
          </div>`
          )
          .join('')}
      </div>

      <div class="card-box">
        <h2>Método de entrega</h2>
        <div class="opt-grid">
          <label class="opt" data-on="${cart.delivery === 'envio' ? '1' : '0'}">
            <input type="radio" name="dv" value="envio" ${cart.delivery === 'envio' ? 'checked' : ''} data-dv>
            <div><div class="t">Envío a domicilio</div><div class="s">Entrega el mismo día antes de las 4:00 p.m. en ${escapeHtml(STATE.city)}</div></div>
            <span class="pill">Gratis</span>
          </label>
          <label class="opt" data-on="${cart.delivery === 'retiro' ? '1' : '0'}">
            <input type="radio" name="dv" value="retiro" ${cart.delivery === 'retiro' ? 'checked' : ''} data-dv>
            <div><div class="t">Retiro en tienda</div><div class="s">Listo en 2 horas · sin costo</div></div>
            <span class="pill">Gratis</span>
          </label>
        </div>
        <div style="margin-top:12px;display:${cart.delivery === 'retiro' ? 'block' : 'none'}" data-store-wrap>
          <label class="field">
            <label>Tienda para retiro</label>
            <select data-store>
              ${STORES.map(([n, a]) => `<option value="${escapeHtml(n)}" ${cart.store === n ? 'selected' : ''}>${escapeHtml(n)} — ${escapeHtml(a)}</option>`).join('')}
            </select>
          </label>
        </div>
      </div>
    </div>

    <aside>
      <div class="card-box">
        <h2>Resumen del pedido</h2>
        <div class="summary-row"><span>Subtotal</span><b>${money(t.subtotal)}</b></div>
        ${t.discount ? `<div class="summary-row" style="color:var(--green)"><span>Descuento (NAVIDAD10)</span><b>− ${money(t.discount)}</b></div>` : ''}
        <div class="summary-row"><span>Envío</span><b style="color:var(--green)">Gratis</b></div>
        <div class="summary-row grand"><span>Total</span><span>${money(t.total)}</span></div>
        <form style="display:flex;gap:8px;margin:12px 0" data-coupon>
          <input class="field" style="flex:1;height:42px;border:1px solid #d2d2d2;border-radius:8px;padding:0 12px" placeholder="Código de descuento" value="${escapeHtml(cart.coupon || '')}">
          <button class="btn btn-ghost" type="submit">Aplicar</button>
        </form>
        <a class="btn btn-red btn-block btn-lg" href="/checkout">Continuar compra</a>
        <div class="secure">🔒 Pago seguro · 3D Secure · Envío gratis</div>
        <div class="pay-logos"><span>VISA</span><span>MC</span><span>AMEX</span><span>DINERS</span><span>PSE</span></div>
      </div>
    </aside>
  </div>`;

  $$('[data-inc]').forEach((b) =>
    b.addEventListener('click', () => {
      const it = getCart().items.find((x) => x.id === b.dataset.inc);
      setQty(b.dataset.inc, (it?.qty || 1) + 1);
    })
  );
  $$('[data-dec]').forEach((b) =>
    b.addEventListener('click', () => {
      const it = getCart().items.find((x) => x.id === b.dataset.dec);
      setQty(b.dataset.dec, (it?.qty || 1) - 1);
    })
  );
  $$('[data-rm]').forEach((b) => b.addEventListener('click', () => removeItem(b.dataset.rm)));
  $$('[data-dv]').forEach((r) =>
    r.addEventListener('change', () => {
      setDelivery(r.value);
      render();
    })
  );
  $('[data-store]')?.addEventListener('change', (e) => {
    setDelivery(getCart().delivery, e.target.value);
    toast('Tienda de retiro: ' + e.target.value);
  });
  $('[data-coupon]')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = e.target.querySelector('input');
    const ok = setCoupon(input.value);
    toast(ok ? 'Cupón aplicado: 10% de descuento' : 'Cupón no válido', ok ? 'icon-cart.svg' : 'icon-menu.svg');
    render();
  });
}
