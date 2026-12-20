#!/usr/bin/env node
/**
 * Regenera las páginas legales del clon usando el TEXTO REAL de olimpica.com
 * (extraído por scripts/fetch-legal-text.mjs). Única excepción autorizada:
 * el bloque de envíos gratis de la página de devoluciones.
 */
import fs from 'node:fs';
import path from 'node:path';

const SRC = path.join('_inspect', 'legal');

const PAGES = {
  terminos: { file: 'terminos.json', title: 'Términos y Condiciones Generales', updated: 'Texto de olimpica.com' },
  privacidad: { file: 'privacidad.json', title: 'Política de Privacidad', updated: 'Texto de olimpica.com' },
  'aviso-privacidad': { file: 'aviso-privacidad.json', title: 'Aviso de Privacidad', updated: 'Texto de olimpica.com' },
  devoluciones: {
    file: 'reversion.json',
    title: 'Reversión de pago y devoluciones',
    updated: 'Texto de olimpica.com · política de envío gratis de este sitio',
    prepend: `
      <h2>Envíos</h2>
      <ul>
        <li><b>Envío gratis en todo el país, sin monto mínimo</b>: no existe un valor a partir del cual el envío sea gratuito, siempre lo es.</li>
        <li>Sin recargos por zona, distancia, peso, volumen ni número de productos.</li>
        <li>Entrega el mismo día para pedidos confirmados antes de las 4:00 p.m. en ciudades con cobertura.</li>
        <li>Retiro en tienda sin costo, listo en 2 horas.</li>
        <li>El costo de envío que aparece en el carrito y en el checkout es siempre <b>$ 0</b>.</li>
      </ul>`,
  },
  pqr: { file: 'contacto.json', title: 'Peticiones, quejas, reclamos y sugerencias (PQR)', updated: 'Texto de olimpica.com' },
};

const esc = (s) =>
  String(s)
    .replace(/&nbsp;/g, ' ')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

function blocksToHtml(blocks) {
  const out = [];
  let open = false;
  for (const b of blocks) {
    const text = esc(b.text);
    if (b.tag === 'li') {
      if (!open) {
        out.push('<ul>');
        open = true;
      }
      out.push(`<li>${text}</li>`);
      continue;
    }
    if (open) {
      out.push('</ul>');
      open = false;
    }
    if (b.tag === 'h2') out.push(`<h2>${text}</h2>`);
    else out.push(`<p>${text}</p>`);
  }
  if (open) out.push('</ul>');
  return out.join('\n');
}

const tpl = (title, updated, body) => `<!doctype html>
<html lang="es-CO">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${title} | Olímpica</title>
    <link rel="stylesheet" href="/src/css/app.css" />
  </head>
  <body>
    <div id="site-header"></div>
    <main class="wrap">
      <nav class="breadcrumb"><a href="/">Inicio</a><span class="sep">›</span><span>${title}</span></nav>
      <article class="legal">
        <h1>${title}</h1>
        <div class="upd">${updated}</div>
${body}
      </article>
    </main>
    <div id="site-footer"></div>
    <script type="module" src="/src/js/pages/legal.js"></script>
  </body>
</html>
`;

for (const [slug, cfg] of Object.entries(PAGES)) {
  const raw = JSON.parse(fs.readFileSync(path.join(SRC, cfg.file), 'utf8'));
  const body = (cfg.prepend || '') + '\n' + blocksToHtml(raw.blocks || []);
  const dir = path.join('legal', slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), tpl(cfg.title, cfg.updated, body));
  console.log('wrote', dir, 'blocks', (raw.blocks || []).length);
}

/* la tienda original no tiene página de cookies: se elimina la nuestra */
fs.rmSync(path.join('legal', 'cookies'), { recursive: true, force: true });
console.log('removed legal/cookies');
