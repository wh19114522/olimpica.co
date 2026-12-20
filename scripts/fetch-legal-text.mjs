#!/usr/bin/env node
/**
 * Trae el texto real de las páginas legales de olimpica.com y lo guarda como
 * bloques ({ tag, text }) para regenerar las páginas del clon.
 *
 *   node scripts/fetch-legal-text.mjs      (una vez, requiere red)
 *   → _inspect/legal/<slug>.json
 */
import fs from 'node:fs';
import path from 'node:path';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const PAGES = {
  terminos: { url: 'https://www.olimpica.com/terminos-y-condiciones', start: /^\s*1\.?\s*ACEPTACI/i },
  privacidad: { url: 'https://www.olimpica.com/politica-de-privacidad', start: /^I\.\s*Qui[eé]nes somos/i },
  'aviso-privacidad': { url: 'https://www.olimpica.com/aviso-de-privacidad', start: /Privacidad del uso de Datos/i },
  reversion: { url: 'https://www.olimpica.com/politica-de-reversion', start: /REVERSI[OÓ]N DE PAGO/i },
  contacto: { url: 'https://www.olimpica.com/contactanos', start: /PQRS/i },
};

const END = /Descarga nuestra aplicación|Síguenos en redes sociales|Términos más buscados|Suscríbete y recibe/i;

const decode = (s) =>
  s
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)));

function toBlocks(html) {
  let h = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<(h[1-6])[^>]*>/gi, '\n##')
    .replace(/<\/(h[1-6])>/gi, '\n')
    .replace(/<li[^>]*>/gi, '\n- ')
    .replace(/<\/li>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/tr>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');

  h = decode(h);
  const lines = h
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length > 1 && !/^(Selecciona tu|Iniciar sesión|Categorías|Supermercado|Medicamentos|Electro|Hogar|Recetas)$/.test(l));

  const blocks = [];
  for (const line of lines) {
    if (line.startsWith('##')) blocks.push({ tag: 'h2', text: line.replace(/^##\s*/, '') });
    else if (line.startsWith('- ')) blocks.push({ tag: 'li', text: line.slice(2) });
    else blocks.push({ tag: 'p', text: line });
  }
  return blocks;
}

function sliceContent(blocks, startRe) {
  let from = blocks.findIndex((b) => startRe.test(b.text));
  if (from === -1) from = 0;
  const out = [];
  for (let i = from; i < blocks.length; i++) {
    if (i > from + 3 && END.test(blocks[i].text)) break;
    out.push(blocks[i]);
  }
  return out;
}

function html(blocks) {
  const out = [];
  let openList = false;
  for (const b of blocks) {
    if (b.tag === 'li' && !openList) {
      out.push('<ul>');
      openList = true;
    }
    if (b.tag !== 'li' && openList) {
      out.push('</ul>');
      openList = false;
    }
    if (b.tag === 'h2') out.push(`<h2>${b.text}</h2>`);
    else if (b.tag === 'li') out.push(`<li>${b.text}</li>`);
    else out.push(`<p>${b.text}</p>`);
  }
  if (openList) out.push('</ul>');
  return out.join('\n');
}

const outDir = path.join('_inspect', 'legal');
fs.mkdirSync(outDir, { recursive: true });

for (const [slug, cfg] of Object.entries(PAGES)) {
  try {
    const res = await fetch(cfg.url, { headers: { 'user-agent': UA } });
    const raw = await res.text();
    const blocks = sliceContent(toBlocks(raw), cfg.start);
    const body = html(blocks);
    fs.writeFileSync(path.join(outDir, slug + '.json'), JSON.stringify({ url: cfg.url, blocks }, null, 1));
    fs.writeFileSync(path.join(outDir, slug + '.html'), body);
    console.log(slug.padEnd(18), res.status, 'blocks', String(blocks.length).padStart(4), 'chars', String(body.length).padStart(6));
  } catch (e) {
    console.log(slug, 'ERR', e.message);
  }
}
