#!/usr/bin/env node
/**
 * Llena el bucket R2 con las imágenes del catálogo SIN pasar por disco.
 *
 *   npm run media:seed -- --limit 20      # prueba (20 variantes)
 *   npm run media:seed                    # todas las variantes usadas por el sitio
 *   npm run media:seed -- --check         # solo informa qué falta (HEAD, no sube)
 *
 * Qué hace por cada variante:
 *   1. calcula la URL exacta que pide el front (`?width=…` o `?width=…&height=…&aspect=true`)
 *   2. si el objeto ya existe en el bucket → lo salta (reanudable)
 *   3. si no: descarga esa URL del CDN original (sin Referer) y la sube como
 *      `media/<sha256(url)>.<ext>` — la misma clave que busca functions/api/img.js
 *
 * Requiere R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY (Object Read & Write, bucket co-olimpica).
 * Opciones: --limit N · --concurrency N (def. 8) · --widths 420,900,160,168,96,124
 *           --products N (solo los primeros N productos) · --check · --probe (solo valida credenciales)
 */
import fs from 'node:fs';
import path from 'node:path';
import { clientFromEnv, sha256HexOf, EXT_BY_TYPE } from './_r2.mjs';

const argv = process.argv.slice(2);
const flag = (name, def = null) => {
  const i = argv.indexOf(name);
  if (i === -1) return def;
  const v = argv[i + 1];
  return v && !v.startsWith('--') ? v : true;
};

const LIMIT = Number(flag('--limit', 0)) || 0;
const CONCURRENCY = Math.max(1, Number(flag('--concurrency', 8)) || 8);
const CHECK_ONLY = Boolean(flag('--check', false));
const PROBE = Boolean(flag('--probe', false));
const PRODUCTS = Number(flag('--products', 0)) || 0;
const WIDTHS = String(flag('--widths', '420,900,160,168,96,124')).split(',').map(Number).filter(Boolean);
const DONE = path.join('_inspect', 'media-seed-done.txt');

const IMG_HOST = /^https?:\/\/(olimpica\.vteximg\.com\.br|olimpica\.vtexassets\.com|qaolimpica\.vtexassets\.com|articulo\.mercadolibre\.com\.co|articulo\.mercadolibre\.com\.mx|www\.colgatepalmolive\.com|www\.hp\.com)\//i;

/** variantes que realmente pide el sitio */
function variants() {
  const urls = new Set();
  const files = fs.readdirSync('public/data/p').sort();
  let products = 0;
  for (const f of files) {
    const data = JSON.parse(fs.readFileSync(path.join('public/data/p', f), 'utf8'));
    for (const id of Object.keys(data)) {
      if (PRODUCTS && products >= PRODUCTS) break;
      products++;
      for (const src of data[id].im || []) {
        if (!IMG_HOST.test(src)) continue;
        for (const w of WIDTHS) {
          // tarjetas / galería / miniaturas: solo width
          urls.add(src + (src.includes('?') ? '&' : '?') + `width=${w}`);
          // carrito / checkout / pedido: width+height+aspect
          if ([168, 96, 124, 300].includes(w)) {
            urls.add(src + (src.includes('?') ? '&' : '?') + `width=${w}&height=${w}&aspect=true`);
          }
        }
      }
    }
  }
  return [...urls];
}

const sha = (s) => sha256HexOf(s);

async function pool(items, size, worker) {
  let i = 0;
  const stats = { done: 0, skipped: 0, failed: 0, bytes: 0 };
  const t0 = Date.now();
  await Promise.all(
    Array.from({ length: size }, async () => {
      while (i < items.length) {
        const item = items[i++];
        try {
          await worker(item, stats);
        } catch (e) {
          stats.failed++;
          if (stats.failed <= 5) console.error('fallo', String(e.message).slice(0, 140), '·', item.slice(-60));
        }
        const n = stats.done + stats.skipped + stats.failed;
        if (n % 200 === 0) {
          const rate = n / ((Date.now() - t0) / 1000);
          console.log(`… ${n}/${items.length} · ${rate.toFixed(1)}/s · subidos ${stats.done} · ya estaban ${stats.skipped} · fallos ${stats.failed} · ${(stats.bytes / 1048576).toFixed(1)} MB`);
        }
      }
    })
  );
  return stats;
}

async function main() {
  const client = clientFromEnv({});
  console.log(`bucket=${client.bucket} · endpoint=${client.host}`);

  if (PROBE) {
    const ok = await client.head('media/_probe');
    console.log(ok ? 'PROBE: credenciales OK (objeto _probe existe)' : 'PROBE: credenciales OK (bucket accesible, objeto _probe no existe)');
    return;
  }

  const all = variants();
  const todo = LIMIT ? all.slice(0, LIMIT) : all;
  console.log(`variantes totales=${all.length} · a procesar=${todo.length} · concurrencia=${CONCURRENCY}${CHECK_ONLY ? ' · modo CHECK' : ''}`);

  const done = fs.existsSync(DONE) ? new Set(fs.readFileSync(DONE, 'utf8').split('\n').filter(Boolean)) : new Set();
  const pending = todo.filter((u) => !done.has(u));
  console.log(`ya en registro local=${todo.length - pending.length} · pendientes=${pending.length}`);

  const out = fs.createWriteStream(DONE, { flags: 'a' });
  const stats = await pool(pending, CONCURRENCY, async (src, s) => {
    const res = await fetch(src, { headers: { accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8' } });
    if (!res.ok) throw new Error('upstream ' + res.status);
    const type = res.headers.get('content-type') || 'image/jpeg';
    const ext = EXT_BY_TYPE[type.split(';')[0].trim()] || 'jpg';
    const key = `media/${sha(src)}.${ext}`;
    const buf = Buffer.from(await res.arrayBuffer());

    if (CHECK_ONLY) {
      const exists = await client.head(key);
      exists ? s.skipped++ : s.done++;
      return;
    }
    const exists = await client.head(key);
    if (exists) {
      s.skipped++;
    } else {
      await client.put(key, buf, type);
      s.done++;
      s.bytes += buf.length;
    }
    out.write(src + '\n');
  });

  out.end();
  console.log(`fin: subidos ${stats.done} · ya estaban ${stats.skipped} · fallos ${stats.failed} · ${(stats.bytes / 1048576).toFixed(1)} MB`);
}

main().catch((e) => {
  console.error('ERROR:', e.message);
  process.exit(1);
});

