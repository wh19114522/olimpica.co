/* Header / nav / mega menu / cart drawer / footer / cookie bar / entry popup. */
import { $, $$, money, escapeHtml, debounce, readJson, writeJson } from './util.js';
import { getCart, totals, addItem, setQty, removeItem, onChange } from './cart.js';
import { loadCats, getIndex, searchProducts } from './data.js';

const CITIES = [
  'Barranquilla',
  'Bogotá',
  'Cartagena',
  'Medellín',
  'Santa Marta',
  'Sincelejo',
  'Valledupar',
  'Montería',
  'Bucaramanga',
  'Pereira',
  'Armenia',
  'Ibagué',
  'Neiva',
  'Villavicencio',
  'Cúcuta',
];

export const STATE = { city: 'Barranquilla' };

const icon = (n, cls = '') => `<img src="/assets/img/${n}" alt="" class="${cls}" loading="lazy">`;

function topbar() {
  return `
  <div class="topbar">
    <div class="topbar-in">
      <a href="/" aria-label="Olímpica"><img src="/assets/img/brand-olimpica.svg" alt="Olímpica"></a>
      <a href="https://bancoserfinanza.com/" target="_blank" rel="noopener noreferrer" aria-label="Banco Serfinanza"><img src="/assets/img/brand-serifinanza.svg" alt="Banco Serfinanza"></a>
      <a href="https://viajarolimpica.com/" target="_blank" rel="noopener noreferrer" aria-label="Viajar Olímpica"><img src="/assets/img/brand-viajes.svg" alt="Viajar Olímpica"></a>
      <a href="https://www.olimpica.com/junior" target="_blank" rel="noopener noreferrer" class="tall" aria-label="Junior Tienda Oficial"><img src="/assets/img/brand-junior.svg" alt="Junior"></a>
      <a href="https://www.droguerialaeconomia.com/" target="_blank" rel="noopener noreferrer" aria-label="Droguería La Economía"><img src="/assets/img/brand-la-economia.svg" alt="La Economía"></a>
      <a href="https://tiendasisimo.com/" target="_blank" rel="noopener noreferrer" aria-label="Tienda Ísimo"><img src="/assets/img/brand-isimo.svg" alt="Ísimo"></a>
    </div>
  </div>`;
}

export function headerHtml({ lite = false } = {}) {
  if (lite) {
    return `
    <header class="header">
      <div class="header-in header-lite">
        <a class="logo-link" href="/" aria-label="Olímpica, ir al inicio">
          <img src="/assets/img/logo-header.svg" alt="Olímpica.com">
        </a>
        <div class="lite-note">🔒 Compra segura · envío gratis · entrega el mismo día</div>
        <a class="act" href="/carrito/" style="margin-left:auto">${icon('icon-cart.svg')}<span class="label">Mi carrito</span></a>
      </div>
    </header>`;
  }
  return `
  ${topbar()}
  <header class="header">
    <div class="header-in">
      <a class="logo-link" href="/" aria-label="Olímpica, ir al inicio">
        <img src="/assets/img/logo-header.svg" alt="Olímpica.com">
      </a>

      <button class="delivery" type="button" data-open-city>
        <span class="d-ico">${icon('icon-shipping.svg')}</span>
        <span>
          <span class="d-t">Selecciona tu<br>Método de envío</span>
          <span class="d-v" data-city>${escapeHtml(STATE.city)}</span>
        </span>
      </button>

      <form class="searchbox" role="search" autocomplete="off" data-search-form>
        ${icon('icon-search.svg')}
        <input type="search" name="q" placeholder="Encuentra todo lo que necesitas" aria-label="Buscar productos" data-search-input>
        <button class="go" type="submit" aria-label="Buscar">${icon('icon-search.svg')}</button>
        <div class="suggest" data-suggest></div>
      </form>

      <div class="actions">
        <a class="act" href="/cuenta/ingresar/" data-login-link>${icon('icon-user.svg')}<span class="label" data-account-label>Iniciar sesión</span></a>
        <a class="act-icon" href="/cuenta/?tab=favoritos" aria-label="Favoritos">${icon('icon-wishlist.svg')}</a>
        <button class="act-icon" type="button" data-open-cart aria-label="Carrito">
          ${icon('icon-cart.svg')}
          <span class="badge" data-cart-count>0</span>
        </button>
      </div>
    </div>
  </header>

  <nav class="nav" aria-label="Categorías">
    <div class="nav-in">
      <button class="burger" type="button" data-open-menu aria-label="Abrir menú">${icon('icon-menu.svg')}</button>
      <button class="nav-cat" type="button" data-open-mega>
        ${icon('icon-menu.svg')}<span>Categorías</span>
      </button>
      <a class="nav-flash" href="/ofertas/" aria-label="Flash, ofertas">
        <img src="/assets/img/logo-flash.svg" alt="Flash">
      </a>
      <div class="nav-tiles">
        <a class="nav-tile" href="/categoria/?id=900000000">${icon('nav-supermercado.png')}<span>Supermercado</span></a>
        <a class="nav-tile" href="/categoria/?id=901000000">${icon('nav-medicamentos.png')}<span>Medicamentos</span></a>
        <a class="nav-tile" href="/categoria/?id=6000000">${icon('nav-electro.png')}<span>Electro</span></a>
        <a class="nav-tile" href="/categoria/?id=3000000">${icon('nav-hogar.png')}<span>Hogar</span></a>
      </div>
      <div class="nav-right">
        <a href="/tiendas/">${icon('icon-pin.png')}<span>Tiendas</span></a>
        <a href="/legal/devoluciones/">${icon('icon-shipping.svg')}<span>Envíos y devoluciones</span></a>
        <a href="/legal/pqr/">${icon('icon-user.svg')}<span>Ayuda</span></a>
      </div>
      <div class="nav-search">
        <form class="searchbox" role="search" autocomplete="off" data-search-form>
          ${icon('icon-search.svg')}
          <input type="search" name="q" placeholder="Buscar en Olimpica.com" aria-label="Buscar productos" data-search-input>
          <button class="go" type="submit" aria-label="Buscar">${icon('icon-search.svg')}</button>
          <div class="suggest" data-suggest></div>
        </form>
      </div>
    </div>
  </nav>

  <button class="locstrip" type="button" data-open-city>
    ${icon('icon-pin.png')}
    <span>Estas Viendo Productos Para</span>
    <b data-city>${escapeHtml(STATE.city)}</b>
  </button>

  <nav class="tabbar" aria-label="Accesos rápidos">
    <a class="tab" href="/categoria/?id=900000000"><img src="/assets/img/nav-supermercado.png" alt=""><span>Supermercado</span></a>
    <a class="tab" href="/categoria/?id=901000000"><img src="/assets/img/nav-medicamentos.png" alt=""><span>Medicamentos</span></a>
    <a class="tab" href="/categoria/?id=6000000"><img src="/assets/img/nav-electro.png" alt=""><span>Electro</span></a>
    <a class="tab" href="/categoria/?id=3000000"><img src="/assets/img/nav-hogar.png" alt=""><span>Hogar</span></a>
    <button class="tab" type="button" data-open-menu><img src="/assets/img/icon-menu.svg" alt=""><span>Ver más</span></button>
  </nav>

  <div class="mega" data-mega></div>
  <div class="mobile-menu" data-mobile-menu>
    <div class="mobile-menu-panel" data-mobile-panel></div>
  </div>`;
}

export function footerHtml() {
  const cats = [
    ['Supermercado', '/categoria/?id=900000000'],
    ['Medicamentos', '/categoria/?id=901000000'],
    ['Electrodomésticos y Tecnología', '/categoria/?id=6000000'],
    ['Hogar', '/categoria/?id=3000000'],
    ['Belleza', '/categoria/?id=8000000'],
    ['Deportes', '/categoria/?id=14000000'],
    ['Juguetería', '/categoria/?id=11000000'],
    ['Moda', '/categoria/?id=726000000'],
  ];
  const help = [
    ['PQR y contacto', '/legal/pqr/'],
    ['Domicilios', '/tiendas/'],
    ['Tiendas y horarios', '/tiendas/'],
    ['Domicilios', '/legal/devoluciones/'],
    ['Preguntas frecuentes', '/legal/pqr/'],
  ];
  const company = [
    ['Sobre Olímpica', '/legal/terminos/'],
    ['Tarjeta Olímpica', '/ofertas/'],
    ['Trabaja con nosotros', '/legal/pqr/'],
    ['Proveedores', '/legal/pqr/'],
  ];
  const legal = [
    ['Términos y Condiciones Generales', '/legal/terminos/'],
    ['Aviso de Privacidad', '/legal/aviso-privacidad/'],
    ['Política de Privacidad', '/legal/privacidad/'],
    ['Política de Reversión de pago', '/legal/devoluciones/'],
    ["Aviso de Privacidad PQR's", 'https://www.olimpica.com/aviso-de-privacidad-pqrs'],
    ['Términos de Marketplace', 'https://www.olimpica.com/terminos-y-condiciones-marketplace'],
    ['Términos y Condiciones Flash', 'https://www.olimpica.com/terminos-condiciones-flash'],
    ['Términos de Promociones', 'https://www.olimpica.com/terminos-y-condiciones-de-promociones'],
  ];
  const col = (title, links) =>
    `<div><h4>${title}</h4>${links.map(([t, h]) => `<a href="${h}">${t}</a>`).join('')}</div>`;

  return `
  <footer class="footer">
    <div class="wrap">
      <div class="footer-apps">
        <div>
          <h4>Descarga nuestra aplicación</h4>
          <div class="app-badges">
            <a href="https://play.google.com/store/search?q=olimpica&c=apps" target="_blank" rel="noopener noreferrer"><img src="/assets/img/app-google-play.svg" alt="Google Play"></a>
            <a href="https://apps.apple.com/co/search?term=olimpica" target="_blank" rel="noopener noreferrer"><img src="/assets/img/app-apple.svg" alt="App Store"></a>
          </div>
        </div>
        <div>
          <h4>Síguenos en redes sociales</h4>
          <div class="social">
            <a href="https://www.facebook.com/SupertiendaOlimpica" target="_blank" rel="noopener noreferrer" aria-label="Facebook">f</a>
            <a href="https://www.instagram.com/supertiendasolimpica/" target="_blank" rel="noopener noreferrer" aria-label="Instagram">ig</a>
            <a href="https://twitter.com/olimpicaSA" target="_blank" rel="noopener noreferrer" aria-label="X">X</a>
            <a href="https://www.youtube.com/channel/UCkD9Zd_ih6oH-j9nz3_oDmw" target="_blank" rel="noopener noreferrer" aria-label="YouTube">▶</a>
          </div>
        </div>
        <div>
          <h4>Servicio al cliente</h4>
          <div style="font-size:13px;color:var(--muted);line-height:1.7">
            <div>servicioalcliente@olimpica.com.co</div>
            <div>WhatsApp 321 358 17 17</div>
            <div>Tel. 323 254 09 99</div>
          </div>
        </div>
      </div>

      <div class="footer-cols">
        ${col('Categorías', cats)}
        ${col('Contenido', [['Catálogos y revistas', '/ofertas/'], ['Recetas', '/ofertas/'], ['Tendencias', '/ofertas/'], ['Blog', '/ofertas/']])}
        ${col('¿Necesitas ayuda?', help)}
        ${col('Nuestra empresa', company)}
        ${col('Información legal', legal)}
      </div>
    </div>

    <div class="footer-legal">
      <div class="wrap">
        <div class="pay-row">
          <span>VISA</span><span>MASTERCARD</span><span>AMEX</span><span>DINERS</span><span>PSE</span><span>EFECTY</span><span>NEQUI</span><span>DAVIPLATA</span>
        </div>
        <div>Supertiendas y Droguería Olímpica S.A. - Nit 890.107.487 - Dirección de notificación: Calle 53 No. 46-192 local 3-01 Teléfono: 3232540999 - Correo: servicioalcliente@olimpica.com.co</div>
        <div class="footer-bottom">
          <img class="footer-logo" src="/assets/img/logo-footer.svg" alt="Olímpica">
          <div>Copyright o Actualización 2023 OLÍMPICA S.A. Derechos Reservados.</div>
          <div style="display:flex;gap:14px">
            <a href="/legal/terminos/">Términos</a>
            <a href="/legal/privacidad/">Privacidad</a>
            <a href="/legal/devoluciones/">Reversión</a>
          </div>
        </div>
      </div>
    </div>
  </footer>`;
}

export function cartDrawerHtml() {
  return `
  <div class="drawer" data-cart-drawer>
    <div class="drawer-bg" data-close-cart></div>
    <aside class="drawer-panel" aria-label="Carrito">
      <div class="drawer-head">
        <h3>Mi carrito</h3>
        <button type="button" data-close-cart aria-label="Cerrar" style="font-size:22px">×</button>
      </div>
      <div class="drawer-body" data-cart-body></div>
      <div class="drawer-foot" data-cart-foot></div>
    </aside>
  </div>`;
}

/* ------------------------------------------------------------------ mount */

let catsCache = null;

export async function mountShell({ home = false, lite = false } = {}) {
  if (home) document.body.classList.add('is-home');
  const head = document.getElementById('site-header');
  const foot = document.getElementById('site-footer');
  if (head) head.innerHTML = headerHtml({ lite });
  if (foot) foot.innerHTML = footerHtml();
  document.body.insertAdjacentHTML('beforeend', cartDrawerHtml());
  document.body.insertAdjacentHTML('beforeend', `<div class="toasts" data-toasts></div>`);

  const savedCity = readJson('olimpica.city', null);
  if (savedCity) {
    STATE.city = savedCity;
    const el = $('[data-city]');
    if (el) el.textContent = savedCity;
  }

  wireSearch();
  wireCart();
  if (!lite) {
    wireMega();
    wireMobileMenu();
    wireCity();
  }
  wireAccount();
  paintCart();
  onChange(paintCart);
  $('[data-cart-count]')?.setAttribute('data-ready', '1');
}

/* ----------------------------------------------------------------- search */

function wireSearch() {
  const forms = $$('[data-search-form]');
  if (!forms.length) return;

  let idx = null;

  for (const form of forms) {
    const input = $('[data-search-input]', form);
    const box = $('[data-suggest]', form);
    if (!input || !box) continue;

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = input.value.trim();
      if (!q) return;
      location.href = '/buscar/?q=' + encodeURIComponent(q);
    });

    const run = debounce(async () => {
      const q = input.value.trim();
      if (q.length < 2) {
        box.dataset.open = '0';
        box.innerHTML = '';
        return;
      }
      try {
        if (!idx) idx = await getIndex();
      } catch {
        return;
      }
      const hits = searchProducts(idx, q, 6);
      const IMG = 'https://olimpica.vtexassets.com/arquivos/ids/';
      box.innerHTML = hits.length
        ? hits
            .map(
              (p) => `<a href="/producto/?id=${p.id}">
                <img src="${IMG}${escapeHtml(p.key)}?width=80&height=80&aspect=true" alt="" loading="lazy">
                <span class="sn">${escapeHtml(p.name)}</span>
                <span class="sp">${money(p.price)}</span>
              </a>`
            )
            .join('')
        : `<div class="empty">No encontramos resultados para “${escapeHtml(q)}”. Intenta con otra palabra.</div>`;
      box.dataset.open = '1';
    }, 170);

    input.addEventListener('input', run);
    input.addEventListener('focus', () => {
      if (input.value.trim().length >= 2) run();
    });
    document.addEventListener('click', (e) => {
      if (!form.contains(e.target)) box.dataset.open = '0';
    });
  }
}

/* ------------------------------------------------------------------- menu */

async function wireMega() {
  const mega = $('[data-mega]');
  const openBtn = $('[data-open-mega]');
  if (!mega || !openBtn) return;

  const close = () => {
    mega.dataset.open = '0';
  };

  openBtn.addEventListener('click', async (e) => {
    e.preventDefault();
    if (mega.dataset.open === '1') {
      close();
      return;
    }
    if (!catsCache) {
      try {
        catsCache = await loadCats();
      } catch {
        return;
      }
    }
    mega.innerHTML = megaHtml(catsCache);
    mega.dataset.open = '1';
    wireMegaRows(mega);
  });

  document.addEventListener('click', (e) => {
    if (mega.dataset.open === '1' && !mega.contains(e.target) && !openBtn.contains(e.target)) close();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
  });
}

function megaHtml(cats) {
  return `<div class="mega-in">
    <div class="mega-list" data-mega-list>
      ${cats
        .map(
          (c, i) =>
            `<a href="/categoria/?id=${c.id}" data-mega-row="${c.id}" data-idx="${i}">${escapeHtml(c.n)}<span>›</span></a>`
        )
        .join('')}
    </div>
    <div class="mega-panel" data-mega-panel></div>
  </div>`;
}

function wireMegaRows(root) {
  const panel = $('[data-mega-panel]', root);
  const list = $('[data-mega-list]', root);
  const paint = (cat) => {
    panel.innerHTML = `
      <h4>${escapeHtml(cat.n)}</h4>
      <div class="mega-cols">
        ${(cat.ch || [])
          .map((c) => `<a href="/categoria/?id=${c.id}">${escapeHtml(c.n)} <span style="color:#aaa">(${c.c})</span></a>`)
          .join('') || `<a href="/categoria/?id=${cat.id}">Ver todo ${escapeHtml(cat.n)}</a>`}
      </div>`;
    $$('a', list).forEach((a) => (a.dataset.active = a.dataset.megaRow === cat.id ? '1' : '0'));
  };
  const first = list.querySelector('a');
  if (first) {
    const cat = findIn(catsCache, first.dataset.megaRow);
    if (cat) paint(cat);
  }
  $$('a', list).forEach((a) => {
    a.addEventListener('mouseenter', () => {
      const cat = findIn(catsCache, a.dataset.megaRow);
      if (cat) paint(cat);
    });
    a.addEventListener('click', () => {
      /* navigating to the category page is the expected behaviour */
    });
  });
}

function findIn(nodes, id) {
  for (const n of nodes) {
    if (n.id === id) return n;
    const hit = n.ch && findIn(n.ch, id);
    if (hit) return hit;
  }
  return null;
}

async function wireMobileMenu() {
  const wrap = $('[data-mobile-menu]');
  const triggers = $$('[data-open-menu]');
  const panel = $('[data-mobile-panel]');
  if (!wrap || !triggers.length || !panel) return;

  for (const btn of triggers) {
    btn.addEventListener('click', async () => {
      if (!catsCache) {
        try {
          catsCache = await loadCats();
        } catch {
          catsCache = [];
        }
      }
      panel.innerHTML = `
      <div class="mm-head"><span>Menú</span><button type="button" data-mm-close style="color:#fff;font-size:22px">×</button></div>
      <a class="mm-item" href="/cuenta/ingresar/">Mi cuenta <small>Iniciar sesión</small></a>
      <a class="mm-item" href="/ofertas/">Ofertas Flash <small>Hasta 70% off</small></a>
      <a class="mm-item" href="/tiendas/">Tiendas y horarios <small>${escapeHtml(STATE.city)}</small></a>
      ${(catsCache || [])
        .map((c) => `<a class="mm-item" href="/categoria/?id=${c.id}">${escapeHtml(c.n)} <small>${c.c}</small></a>`)
        .join('')}
      <a class="mm-item" href="/legal/pqr/">Ayuda <small>PQR</small></a>`;
      wrap.dataset.open = '1';
      $('[data-mm-close]', panel).addEventListener('click', () => (wrap.dataset.open = '0'));
    });
  }
  wrap.addEventListener('click', (e) => {
    if (e.target === wrap) wrap.dataset.open = '0';
  });
}

function wireCity() {
  const btn = $('[data-open-city]');
  if (!btn) return;
  btn.addEventListener('click', () => {
    const current = STATE.city;
    const html = `<div class="modal" data-city-modal data-open="1">
      <div class="modal-bg" data-city-close></div>
      <div class="modal-card" style="width:min(520px,96vw)">
        <button class="modal-close" type="button" data-city-close aria-label="Cerrar">×</button>
        <div style="padding:22px">
          <h3 style="font-size:20px;margin-bottom:4px">¿Dónde quieres recibir tu pedido?</h3>
          <p style="color:var(--muted);font-size:13px;margin-bottom:14px">Elige tu ciudad para ver disponibilidad, entrega el mismo día y retiro en tienda.</p>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            ${CITIES.map(
              (c) =>
                `<button class="chip" type="button" data-pick-city="${escapeHtml(c)}" data-on="${c === current ? '1' : '0'}" style="justify-content:center">${escapeHtml(c)}</button>`
            ).join('')}
          </div>
        </div>
      </div>
    </div>`;
    document.body.insertAdjacentHTML('beforeend', html);
    const modal = $('[data-city-modal]');
    const close = () => modal.remove();
    $$('[data-city-close]', modal).forEach((el) => el.addEventListener('click', close));
    $$('[data-pick-city]', modal).forEach((el) =>
      el.addEventListener('click', () => {
        STATE.city = el.dataset.pickCity;
        writeJson('olimpica.city', STATE.city);
        const label = $('[data-city]');
        if (label) label.textContent = STATE.city;
        close();
        toast('Método de envío actualizado: ' + STATE.city);
      })
    );
  });
}

function wireAccount() {
  const link = $('[data-login-link]');
  const label = $('[data-account-label]');
  if (!link) return;
  const user = readJson('olimpica.user', null);
  if (user && user.email) {
    link.href = '/cuenta/';
    if (label) label.textContent = 'Hola, ' + String(user.name || user.email).split(' ')[0];
  }
}

/* ------------------------------------------------------------------- cart */

function wireCart() {
  document.addEventListener('click', (e) => {
    const open = e.target.closest('[data-open-cart]');
    if (open) {
      e.preventDefault();
      document.querySelector('[data-cart-drawer]').dataset.open = '1';
      paintCart();
    }
    if (e.target.closest('[data-close-cart]')) {
      document.querySelector('[data-cart-drawer]').dataset.open = '0';
    }
    const inc = e.target.closest('[data-cart-inc]');
    if (inc) {
      const id = inc.dataset.cartInc;
      const it = getCart().items.find((x) => x.id === id);
      setQty(id, (it?.qty || 1) + 1);
    }
    const dec = e.target.closest('[data-cart-dec]');
    if (dec) {
      const id = dec.dataset.cartDec;
      const it = getCart().items.find((x) => x.id === id);
      setQty(id, (it?.qty || 1) - 1);
    }
    const rm = e.target.closest('[data-cart-rm]');
    if (rm) removeItem(rm.dataset.cartRm);
  });
}

export function paintCart() {
  const t = totals();
  const badge = $('[data-cart-count]');
  if (badge) {
    badge.textContent = t.count;
    badge.style.display = t.count ? 'grid' : 'none';
  }
  const body = $('[data-cart-body]');
  const foot = $('[data-cart-foot]');
  if (!body) return;

  if (!t.items.length) {
    body.innerHTML = `<div class="empty-state" style="padding:34px 6px">
      <h2 style="font-size:17px">Tu carrito está vacío</h2>
      <p style="font-size:13px">Agrega productos y aprovecha el envío gratis y la entrega el mismo día.</p>
      <a class="btn btn-red" href="/categoria/?id=900000000">Ir al supermercado</a>
    </div>`;
    foot.innerHTML = '';
    return;
  }

  body.innerHTML = t.items
    .map(
      (it) => `<div class="citem">
        <img src="${escapeHtml(imgProxy(`${it.img}?width=124&height=124&aspect=true`))}" alt="" loading="lazy">
        <div>
          <div class="cn">${escapeHtml(it.name)}</div>
          <div class="cp">${money(it.price)}</div>
          <div class="cq">
            <button type="button" data-cart-dec="${it.id}" aria-label="Quitar uno">−</button>
            <b>${it.qty}</b>
            <button type="button" data-cart-inc="${it.id}" aria-label="Agregar uno">+</button>
            <span class="rm" role="button" tabindex="0" data-cart-rm="${it.id}">Eliminar</span>
          </div>
        </div>
        <div style="font-weight:800">${money(it.line)}</div>
      </div>`
    )
    .join('');


  foot.innerHTML = `
    <div class="totals">
      <div class="row"><span>Subtotal</span><b>${money(t.subtotal)}</b></div>
      ${t.discount ? `<div class="row" style="color:var(--green)"><span>Descuento</span><b>− ${money(t.discount)}</b></div>` : ''}
      <div class="row"><span>Envío</span><b style="color:var(--green)">Gratis</b></div>
      <div class="row grand"><span>Total</span><span>${money(t.total)}</span></div>
    </div>
    <div class="freeship">
      <div class="meter"><i style="width:100%"></i></div>
      <div><b>Envío gratis en todo el país.</b> Sin monto mínimo, sin costo por zona ni por peso.</div>
    </div>
    <a class="btn btn-red btn-block" href="/checkout">Finalizar compra</a>
    <a class="btn btn-ghost btn-block" href="/carrito/">Ver mi carrito</a>`;
}

/* ------------------------------------------------------------------ toast */

export function toast(msg, iconName = 'icon-cart.svg') {
  const host = $('[data-toasts]');
  if (!host) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<img src="/assets/img/${iconName}" alt=""> <span>${escapeHtml(msg)}</span>`;
  host.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

/* ------------------------------------------------------------- cookie bar */

export function mountCookieBar() {
  if (readJson('olimpica.cookies', null)) return;
  document.body.insertAdjacentHTML(
    'beforeend',
    `<div class="cookiebar" data-cookiebar>
      <div class="cookiebar-in">
        <div>
          <h4>Utilizamos cookies</h4>
          <p>Este sitio web utiliza cookies y otras tecnologías de seguimiento para mejorar su experiencia de navegación con los siguientes fines: para habilitar la funcionalidad básica del sitio web, para brindar una mejor experiencia en el sitio web, medir su interés en nuestros productos y servicios y personalizar las interacciones de marketing, para mostrar anuncios que sean más relevantes para usted.</p>
        </div>
        <div class="btns">
          <button class="btn btn-red" type="button" data-cookie="all">Aceptar</button>
          <button class="btn btn-blue" type="button" data-cookie="none">Rechazar</button>
          <button class="btn btn-ghost" type="button" data-cookie="config">Configurar</button>
        </div>
      </div>
    </div>`
  );
  const bar = $('[data-cookiebar]');
  bar.dataset.open = '1';
  bar.addEventListener('click', (e) => {
    const pick = e.target.closest('[data-cookie]');
    if (!pick) return;
    writeJson('olimpica.cookies', { mode: pick.dataset.cookie, at: Date.now() });
    bar.dataset.open = '0';
    setTimeout(() => bar.remove(), 250);
  });
}

/* ------------------------------------------------------------ entry popup */

const POPUP_KEY = 'olimpica.promo.v1';
const ONE_HOUR = 3600 * 1000;

export function mountEntryPopup({ delay = 1200 } = {}) {
  const saved = readJson(POPUP_KEY, null);
  let deadline = saved && saved.deadline ? saved.deadline : Date.now() + ONE_HOUR;
  if (!saved || !saved.deadline) writeJson(POPUP_KEY, { deadline, seen: 0 });
  if (saved && saved.closed && Date.now() < deadline) return; // ya cerrado dentro de la hora

  const build = () => {
    const el = document.createElement('div');
    el.className = 'modal';
    el.dataset.open = '1';
    el.innerHTML = `
      <div class="modal-bg" data-promo-close></div>
      <div class="modal-card" role="dialog" aria-modal="true" aria-label="Ofertas de Navidad">
        <button class="modal-close" type="button" data-promo-close aria-label="Cerrar">×</button>
        <a class="promo-hero" href="/ofertas/" aria-label="Ver ofertas">
          <span class="promo-badge">CYBERNAVIDAD · SOLO HOY</span>
          <div class="promo-title">Hasta 70% OFF + Envío GRATIS</div>
          <div class="promo-sub">Entrega el mismo día en ${escapeHtml(STATE.city)} · Retira en tienda sin costo</div>
          <div style="margin-top:12px;border-radius:10px;overflow:hidden">
            <img src="/assets/img/promo-01.png" alt="Ofertas CyberNavidad Olímpica" loading="lazy">
          </div>
        </a>
        <ul class="promo-list">
          <li>Envío gratis en toda tu compra, sin mínimo</li>
          <li>Entrega el mismo día si pides antes de las 4:00 p.m.</li>
          <li>Retiro en tienda disponible en ${escapeHtml(STATE.city)}</li>
        </ul>
        <div class="promo-count">
          <span>La oferta termina en</span>
          <span class="clock" data-promo-clock>
            <span class="unit" data-h>01</span>:<span class="unit" data-m>00</span>:<span class="unit" data-s>00</span>
          </span>
        </div>
        <div class="promo-actions">
          <a class="btn btn-red btn-block btn-lg" href="/ofertas/">Aprovechar ofertas</a>
          <button class="btn btn-ghost btn-block" type="button" data-promo-close>Seguir comprando</button>
        </div>
        <div class="promo-fine">Promoción válida por 1 hora en tu sesión. Precios sujetos a disponibilidad de inventario.</div>
      </div>`;
    document.body.appendChild(el);
    const close = () => {
      el.remove();
      writeJson(POPUP_KEY, { deadline, closed: 1 });
    };
    el.querySelectorAll('[data-promo-close]').forEach((b) => b.addEventListener('click', close));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && document.body.contains(el)) close();
    });
    return el;
  };

  if (Date.now() >= deadline) {
    // la hora ya pasó: reinicia la ventana para la nueva visita
    deadline = Date.now() + ONE_HOUR;
    writeJson(POPUP_KEY, { deadline, seen: 0 });
  }
  setTimeout(build, delay);
  startCountdown(() => deadline);
}

/** shared 1-hour countdown, used by the popup and the flash section */
export function startCountdown(getDeadline) {
  const paint = () => {
    const left = Math.max(0, getDeadline() - Date.now());
    const h = String(Math.floor(left / 3600000)).padStart(2, '0');
    const m = String(Math.floor((left % 3600000) / 60000)).padStart(2, '0');
    const s = String(Math.floor((left % 60000) / 1000)).padStart(2, '0');
    $$('[data-promo-clock]').forEach((clock) => {
      const hs = clock.querySelector('[data-h]');
      const ms = clock.querySelector('[data-m]');
      const ss = clock.querySelector('[data-s]');
      if (hs) hs.textContent = h;
      if (ms) ms.textContent = m;
      if (ss) ss.textContent = s;
    });
  };
  paint();
  setInterval(paint, 1000);
}

export function promoDeadline() {
  const saved = readJson(POPUP_KEY, null);
  if (saved && saved.deadline) return saved.deadline;
  const d = Date.now() + ONE_HOUR;
  writeJson(POPUP_KEY, { deadline: d, seen: 0 });
  return d;
}






