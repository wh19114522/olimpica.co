#!/usr/bin/env node
/**
 * Precalienta / descarga los medios del catálogo para el bucket R2.
 *
 *   node scripts/media-sync.mjs --base https://TU-SITIO.pages.dev
 *       → pide cada imagen al proxy /api/img del sitio. El Worker la trae del
 *         CDN original UNA vez, la deja en R2 y en la caché del edge.
 *         Progreso reanudable en _inspect/media-done.txt
 *
 *   node scripts/media-sync.mjs --mirror ./media
 *       → descarga los bytes a disco con el nombre <sha256>.<ext>, listo para
 *         subir con rclone/wrangler (ver docs/media-r2.md).
 *
 * Opciones: --limit N  --concurrency N (def. 8)  --widths 420,900,160,168,96,124
 *
 * Nota: las variantes de tamaño son las mismas que pide el CSS/JS
 * (`?width=W` para tarjetas/PDP, `?width=W&height=W&aspect=true` para
 * miniaturas de carrito/checkout), así que lo cacheado coincide pixel a pixel.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const args = process.argv.slice(2);
const flag = (name, def = null) => {
  const i = args.indexOf(name);
  return i === -1 ? def : args[i + 1] ?? true;
};
const BASE = String(flag('--base', 'https://olimpica-co.pages.dev')).replace(/\/$/, '');
const MIRROR = flag('--mirror', null);
const LIMIT = Number(flag('--limit', 0)) || 0;
const CONCURRENCY = Number(flag('--concurrency', 8)) || 8;
const WIDTHS = String(flag('--widths', '420,900,160,168,96,124'))
  .split(',')
  .map(Number)
  .filter(Boolean);
const DONE_FILE = path.join('_inspect', 'media-done.txt');

/* ---------------------------------------------------------------- URLs ---- */
const IMG_HOST = /^https?:\/\/(olimpica\.vteximg\.com\.br|olimpica\.vtexassets\.com|qaolimpica\.vtexassets\.com|articulo\.mercadolibre\.com\.co|articulo\.mercadolibre\.com\.mx|www\.colgatepalmolive\.com|www\.hp\.com)\//i;

function withQuery(url, q) {
  return url + (url.includes('?') ? '&' : '?') + q;
}

function collectUrls() {
  const set = new Set();
  const files = fs.readdirSync('public/data/p').map((f) => path.join('public/data/p', f));
  for (const file of files) {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    for (const id of Object.keys(data)) {
      for (const src of data[id].im || []) {
        if (!IMG_HOST.test(src)) continue;
        try {
          const u = new URL(src);
          for (const p of ['width', 'height', 'aspect']) u.searchParams.delete(p);
          set.add(u.toString());
        } catch {}
      }
    }
  }
  return [...set];
}

/* ------------------------------------------------------------- helpers ---- */
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const extFor = (type) => ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif', 'image/svg+xml': 'svg' })[(type || '').split(';')[0].trim()] || 'jpg';

function loadDone() {
  try {
    return new Set(fs.readFileSync(DONE_FILE, 'utf8').split('\n').filter(Boolean));
  } catch {
    return new Set();
  }
}

async function pool(items, size, worker) {
  let index = 0;
  let ok = 0;
  let failed = 0;
  const started = Date.now();
  await Promise.all(
    Array.from({ length: size }, async () => {
      while (index < items.length) {
        const item = items[index++];
        try {
          await worker(item, index);
          ok++;
        } catch {
          failed++;
        }
        if ((ok + failed) % 200 === 0) {
          const rate = (ok + failed) / ((Date.now() - started) / 1000);
          console.log(`… ${ok + failed}/${items.length} · ${rate.toFixed(1)}/s · fallos ${failed}`);
        }
      }
    })
  );
  return { ok, failed };
}

/* ---------------------------------------------------------------- main ---- */
const all = LIMIT ? collectUrls().slice(0, LIMIT) : collectUrls();
const done = loadDone();
const todo = all.filter((u) => !done.has(u));
console.log(`URLs de medios: ${all.length} · ya hechas: ${done.size} · pendientes: ${todo.length}`);
if (!todo.length) process.exit(0);

if (MIRROR) fs.mkdirSync(MIRROR, { recursive: true });
const out = fs.createWriteStream(DONE_FILE, { flags: 'a' });

await pool(todo, CONCURRENCY, async (src) => {
  if (MIRROR) {
    const res = await fetch(src, { headers: { accept: 'image/*' } });
    if (!res.ok) throw new Error(String(res.status));
    const type = res.headers.get('content-type') || 'image/jpeg';
    const file = path.join(MIRROR, `${sha(src)}.${extFor(type)}`);
    fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  } else {
    const res = await fetch(`${BASE}/api/img?src=${encodeURIComponent(src)}`);
    if (!res.ok) throw new Error(String(res.status));
    await res.arrayBuffer();
  }
  out.write(src + '\n');
});

out.end();
console.log('listo:', DONE_FILE);

