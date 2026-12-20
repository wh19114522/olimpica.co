/* Account: login (no credential check), register, profile. */
import { $, $$, money, escapeHtml, readJson, writeJson, formatDate } from '../util.js';
import { mountShell, mountCookieBar, toast, STATE } from '../shell.js';
import { addItem } from '../cart.js';
import { imgUrl, cardHtml, registerCards } from '../catalog.js';
import { loadProducts } from '../data.js';

await mountShell();
mountCookieBar();

const mode = document.body.dataset.mode || 'cuenta';
const user = readJson('olimpica.user', null);

function flash(msg, kind = 'err') {
  const box = $('[data-msg]');
  if (!box) return;
  box.dataset.kind = kind;
  box.textContent = msg;
}

/* --------------------------------------------------------------- login */

if (mode === 'ingresar') {
  if (user) {
    $('[data-auth]').innerHTML = `
      <h1>Ya tienes sesión iniciada</h1>
      <p class="sub">Hola, ${escapeHtml(user.name || user.email)}.</p>
      <a class="btn btn-red" href="/cuenta/">Ir a mi cuenta</a>`;
  } else {
    $('[data-form]')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const email = $('#l-email').value.trim();
      const pass = $('#l-pass').value;
      if (!email || !pass) {
        flash('Escribe tu correo y tu contraseña para continuar.');
        return;
      }
      const known = readJson('olimpica.users', []).find((u) => u.email.toLowerCase() === email.toLowerCase());
      const profile = known || { name: email.split('@')[0], email, phone: '' };
      writeJson('olimpica.user', { ...profile, at: Date.now() });
      toast('¡Bienvenido de nuevo! Sesión iniciada');
      const next = new URLSearchParams(location.search).get('next') || '/cuenta/';
      setTimeout(() => (location.href = next), 500);
      flash('¡Sesión iniciada correctamente! Redirigiendo…', 'ok');
    });
  }
}

/* ------------------------------------------------------------ registro */

if (mode === 'registro') {
  $('[data-form]')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('#r-name').value.trim();
    const email = $('#r-email').value.trim();
    const phone = $('#r-phone').value.trim();
    const pass = $('#r-pass').value;
    const pass2 = $('#r-pass2').value;
    const terms = $('#r-terms').checked;

    if (name.length < 3) return flash('Escribe tu nombre completo.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return flash('El correo no parece válido.');
    if (phone.replace(/\D/g, '').length < 7) return flash('Escribe un teléfono válido.');
    if (pass.length < 6) return flash('La contraseña debe tener al menos 6 caracteres.');
    if (pass !== pass2) return flash('Las contraseñas no coinciden.');
    if (!terms) return flash('Debes aceptar el aviso y la política de privacidad.');

    const users = readJson('olimpica.users', []);
    if (users.some((u) => u.email.toLowerCase() === email.toLowerCase())) {
      return flash('Ya existe una cuenta con este correo. Inicia sesión.');
    }
    users.push({ name, email, phone, at: Date.now() });
    writeJson('olimpica.users', users);
    writeJson('olimpica.user', { name, email, phone, at: Date.now() });
    flash('¡Cuenta creada con éxito! Bienvenido a Olímpica.', 'ok');
    setTimeout(() => (location.href = '/cuenta/'), 700);
  });
}

/* -------------------------------------------------------------- cuenta */

if (mode === 'cuenta') {
  const host = $('[data-account]');
  if (!user) {
    host.innerHTML = `
      <div class="auth-wrap">
        <div class="auth-card">
          <h1>Inicia sesión</h1>
          <p class="sub">Accede a tus pedidos, direcciones y favoritos.</p>
          <a class="btn btn-red btn-block" href="/cuenta/ingresar/">Iniciar sesión</a>
          <div class="auth-alt">¿Aún no tienes cuenta? <a href="/cuenta/registro/">Regístrate</a></div>
        </div>
      </div>`;
  } else {
    const orders = readJson('olimpica.orders', []);
    const favs = readJson('olimpica.favs', []);
    host.innerHTML = `
      <div class="page-head"><div><h1>Mi cuenta</h1><div class="count">Hola, ${escapeHtml(user.name || user.email)} · ${escapeHtml(STATE.city)}</div></div>
        <button class="btn btn-ghost" type="button" data-logout>Cerrar sesión</button>
      </div>
      <div class="account-grid">
        <aside class="account-nav">
          <a href="/cuenta/" data-on="1">Mis pedidos</a>
          <a href="/cuenta/?tab=favoritos">Favoritos (${favs.length})</a>
          <a href="/legal/devoluciones/">Devoluciones</a>
          <a href="/legal/pqr/">PQR</a>
        </aside>
        <section>
          <div class="card-box">
            <h2>Mis pedidos</h2>
            ${
              orders.length
                ? orders
                    .map(
                      (o) => `<div style="border:1px solid var(--line);border-radius:10px;padding:12px;margin-bottom:10px">
                      <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap">
                        <b>${escapeHtml(o.order)}</b>
                        <span style="color:var(--muted);font-size:12.5px">${escapeHtml(formatDate(o.at))}</span>
                        <span style="font-weight:800">${money(o.total)}</span>
                      </div>
                      <div style="font-size:12.5px;color:var(--muted);margin-top:4px">${o.items.length} producto(s) · ${o.delivery === 'retiro' ? 'Retiro en tienda' : 'Envío a domicilio'} · ${escapeHtml(o.city || STATE.city)}</div>
                    </div>`
                    )
                    .join('')
                : `<p style="color:var(--muted);font-size:13.5px">Todavía no tienes pedidos. <a href="/ofertas/" style="color:var(--blue);text-decoration:underline">Ver ofertas</a></p>`
            }
          </div>
          <div class="card-box">
            <h2>Mis datos</h2>
            <div class="kv" style="grid-template-columns:140px 1fr">
              <div class="k">Nombre</div><div>${escapeHtml(user.name || '—')}</div>
              <div class="k">Correo</div><div>${escapeHtml(user.email || '—')}</div>
              <div class="k">Teléfono</div><div>${escapeHtml(user.phone || '—')}</div>
            </div>
          </div>
          <div class="card-box">
            <h2>Mis favoritos</h2>
            <div data-favs><p style="color:var(--muted);font-size:13px">Cargando favoritos…</p></div>
          </div>
        </section>
      </div>`;
    $('[data-logout]')?.addEventListener('click', () => {
      localStorage.removeItem('olimpica.user');
      toast('Sesión cerrada');
      setTimeout(() => (location.href = '/'), 400);
    });

    /* pestaña de favoritos */
    const tab = new URLSearchParams(location.search).get('tab');
    const navFav = document.querySelector('.account-nav a[href*="favoritos"]');
    if (navFav) navFav.dataset.on = tab === 'favoritos' ? '1' : '';
    {
      const host2 = $('[data-favs]');
      if (host2) {
        const ids = readJson('olimpica.favs', []);
        if (!ids.length) {
          host2.innerHTML = `<p style="color:var(--muted);font-size:13.5px">Aún no tienes favoritos. Toca el corazón en cualquier producto.</p>`;
        } else {
          try {
            const map = await loadProducts(ids.slice(0, 60));
            const list = [...map.values()].map((p) => ({ i: p.i, n: p.n, b: p.b, p: p.p, l: p.l, q: p.q, im: p.im[0], c: p.c }));
            host2.innerHTML = `<div class="product-grid">${list.map((c) => cardHtml(c)).join('')}</div>`;
            registerCards(list);
          } catch {
            host2.innerHTML = `<p style="color:var(--muted)">No se pudieron cargar los favoritos.</p>`;
          }
        }
      }
    }
  }
}
