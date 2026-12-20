/* Store locator (retiro en tienda). */
import { $, $$, escapeHtml, readJson, writeJson } from '../util.js';
import { mountShell, mountCookieBar, toast } from '../shell.js';

const STORES = [
  ['Barranquilla', 'Olímpica Barranquilla 72', 'Cra. 72 # 76-30', '7:00 a.m. – 10:00 p.m.', true],
  ['Barranquilla', 'Olímpica Alto Prado', 'Cra. 52 # 78-20', '7:00 a.m. – 10:00 p.m.', true],
  ['Barranquilla', 'Olímpica Villa Santos', 'Cra. 51B # 98-40', '7:00 a.m. – 10:00 p.m.', true],
  ['Barranquilla', 'Olímpica Buenavista', 'Cra. 53 # 99-60', '8:00 a.m. – 9:00 p.m.', true],
  ['Barranquilla', 'Olímpica Miramar', 'Cra. 46 # 76-120', '7:00 a.m. – 10:00 p.m.', true],
  ['Bogotá', 'Olímpica Suba', 'Av. Suba # 115-20', '7:00 a.m. – 10:00 p.m.', true],
  ['Bogotá', 'Olímpica Kennedy', 'Cll. 38 Sur # 72-30', '7:00 a.m. – 10:00 p.m.', false],
  ['Cartagena', 'Olímpica Bocagrande', 'Cra. 2 # 5-40', '7:00 a.m. – 10:00 p.m.', true],
  ['Cartagena', 'Olímpica El Bosque', 'Cra. 12 # 65-10', '7:00 a.m. – 9:00 p.m.', true],
  ['Medellín', 'Olímpica Laureles', 'Cra. 76 # 33-45', '8:00 a.m. – 10:00 p.m.', true],
  ['Santa Marta', 'Olímpica Rodadero', 'Cll. 5 # 2-20', '7:00 a.m. – 10:00 p.m.', true],
  ['Sincelejo', 'Olímpica Sincelejo Centro', 'Cll. 20 # 15-30', '7:00 a.m. – 9:00 p.m.', true],
  ['Valledupar', 'Olímpica Valledupar Norte', 'Cra. 19 # 12-40', '7:00 a.m. – 9:00 p.m.', false],
  ['Montería', 'Olímpica Montería 27', 'Cra. 27 # 20-10', '7:00 a.m. – 9:00 p.m.', true],
  ['Bucaramanga', 'Olímpica Cabecera', 'Cll. 48 # 34-20', '8:00 a.m. – 9:00 p.m.', true],
];

await mountShell();
mountCookieBar();

const host = $('[data-stores]');
const chips = $('[data-cities]');
const cities = [...new Set(STORES.map((s) => s[0]))];
let active = readJson('olimpica.city', 'Barranquilla');

function paint() {
  chips.innerHTML = ['Todas', ...cities]
    .map(
      (c) =>
        `<button class="chip" type="button" data-city="${escapeHtml(c)}" data-on="${(c === 'Todas' && active === 'Todas') || c === active ? '1' : '0'}">${escapeHtml(c)}</button>`
    )
    .join('');
  const list = STORES.filter((s) => active === 'Todas' || s[0] === active);
  host.innerHTML = list
    .map(
      ([city, name, addr, hours, pickup]) => `<article class="card-box" style="display:grid;gap:6px">
      <div style="display:flex;align-items:center;gap:8px;justify-content:space-between">
        <b style="font-size:15px">${escapeHtml(name)}</b>
        ${pickup ? `<span class="pill" style="background:#e8f6ec;color:#0f8a3d;font-size:11px;font-weight:800;padding:3px 8px;border-radius:999px">Retiro disponible</span>` : `<span style="font-size:11px;color:var(--muted)">Solo compra presencial</span>`}
      </div>
      <div style="font-size:13px;color:var(--muted)">${escapeHtml(addr)} · ${escapeHtml(city)}</div>
      <div style="font-size:13px">Horario: ${escapeHtml(hours)}</div>
      <div style="display:flex;gap:8px;margin-top:6px">
        <button class="btn btn-ghost" type="button" data-pick="${escapeHtml(name)}">Usar esta tienda</button>
        <a class="btn btn-red" href="/categoria/?id=900000000">Comprar aquí</a>
      </div>
    </article>`
    )
    .join('');
  $$('[data-city]', chips).forEach((b) =>
    b.addEventListener('click', () => {
      active = b.dataset.city;
      paint();
    })
  );
  $$('[data-pick]').forEach((b) =>
    b.addEventListener('click', () => {
      writeJson('olimpica.city', active === 'Todas' ? 'Barranquilla' : active);
      writeJson('olimpica.store', b.dataset.pick);
      toast('Tienda seleccionada: ' + b.dataset.pick);
    })
  );
}

paint();
