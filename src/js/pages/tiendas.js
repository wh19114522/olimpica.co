/* Tiendas: replica la página "Nuestras tiendas" del sitio original.
   Los datos por tienda no son públicos (Master Data responde 403 y la lista
   vive en la app de geolocalización), así que aquí se muestran los datos
   agregados reales y el buscador por ciudad enlaza al localizador oficial. */
import { $, $$, escapeHtml, readJson, writeJson } from '../util.js';
import { mountShell, mountCookieBar, toast } from '../shell.js';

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
  'Manizales',
  'Pasto',
  'Cali',
  'Riohacha',
  'Magangué',
];

const LOCATOR = 'https://www.olimpica.com/nuestras-tiendas';

await mountShell();
mountCookieBar();

const host = $('[data-tiendas]');
let filtered = [...CITIES];

function paint() {
  host.innerHTML = `
    <section class="store-hero">
      <img src="/assets/img/img-stores.png" alt="Tiendas Olímpica" onerror="this.style.display='none'">
      <p>En Olímpica cuentas con <b>más de 400 tiendas</b> a tu disposición en <b>118 municipios</b> y <b>21 departamentos</b> del país.</p>
    </section>

    <div class="store-search">
      <label class="field" style="flex:1;min-width:0">
        <input type="search" data-store-q placeholder="¿En qué ciudad te encuentras?" aria-label="Ciudad">
      </label>
      <button class="btn btn-yellow" type="button" data-store-go>Buscar</button>
    </div>

    <div class="store-cities" data-store-cities>
      ${filtered
        .map(
          (c) => `<article class="store-city">
          <b>${escapeHtml(c)}</b>
          <span>Retiro en tienda · sin costo</span>
          <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">
            <a class="btn btn-red" href="${LOCATOR}" target="_blank" rel="noopener noreferrer">Ver tiendas</a>
            <button class="btn btn-ghost" type="button" data-pick-city="${escapeHtml(c)}">Usar esta ciudad</button>
          </div>
        </article>`
        )
        .join('') || `<p style="color:var(--muted)">No encontramos esa ciudad en la lista. Usa el localizador oficial.</p>`}
    </div>

    <section class="store-app">
      <div>
        <h3>Compra tu mercado descargando tu APP Olímpica</h3>
        <p>¡En un solo clic!</p>
        <div class="app-badges" style="margin-top:12px">
          <a href="https://play.google.com/store/search?q=olimpica&c=apps" target="_blank" rel="noopener noreferrer"><img src="/assets/img/app-google-play.svg" alt="Google Play"></a>
          <a href="https://apps.apple.com/co/search?term=olimpica" target="_blank" rel="noopener noreferrer"><img src="/assets/img/app-apple.svg" alt="App Store"></a>
        </div>
      </div>
      <img src="/assets/img/img-app.png" alt="App Olímpica">
    </section>`;

  $('[data-store-go]')?.addEventListener('click', () => {
    const q = ($('[data-store-q]').value || '').trim().toLowerCase();
    filtered = q ? CITIES.filter((c) => c.toLowerCase().includes(q)) : [...CITIES];
    paint();
  });
  $('[data-store-q]')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') $('[data-store-go]')?.click();
  });
  $$('[data-pick-city]').forEach((b) =>
    b.addEventListener('click', () => {
      writeJson('olimpica.city', b.dataset.pickCity);
      toast('Ciudad de entrega: ' + b.dataset.pickCity);
    })
  );
}

paint();

