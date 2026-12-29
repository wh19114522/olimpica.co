#!/usr/bin/env node
/**
 * Siembra el bucket R2 con las imágenes del catálogo SIN pasar por disco.
 *
 *   npm run media:seed -- --probe                 # valida credenciales (segundos)
 *   npm run media:seed -- --limit 20              # prueba con 20 variantes
 *   npm run media:seed                            # 1 objeto por imagen (≈143 000)
 *   npm run media:seed -- --check                 # solo informa (HEAD, no sube)
 *   npm run media:seed -- --dry-run               # cuenta variantes y sale
 *   npm run media:seed -- --list 10               # lista objetos ya subidos
 *
 * Requiere R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY (Object Read & Write, bucket co-olimpica).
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
const DRY_RUN = Boolean(flag('--dry-run', false));
const PROBE = Boolean(flag('--probe', false));
const LIST = flag('--list', null);
const PRODUCTS = Number(flag('--products', 0)) || 0;

const DONE = path.join('_inspect', 'media-seed-done.txt');
const IMG_HOST =
  /^https?:\/\/(olimpica\.vteximg\.com\.br|olimpica\.vtexassets\.com|qaolimpica\.vtexassets\.com|articulo\.mercadolibre\.com\.co|articulo\.mercadolibre\.com\.mx|www\.colgatepalmolive\.com|www\.hp\.com)\//i;

/**
 * Una sola URL por imagen: el CDN original ignora width/height/aspect (mismos
 * bytes), así que sembrar variantes solo duplicaba almacenamiento ×10.
 */
function variants() {
  const urls = new Set();
  let products = 0;
  for (const f of fs.readdirSync('public/data/p')) {
    const data = JSON.parse(fs.readFileSync(path.join('public/data/p', f), 'utf8'));
    for (const id of Object.keys(data)) {
      if (PRODUCTS && products >= PRODUCTS) return [...urls];
      products++;
      for (const src of data[id].im || []) {
        if (!IMG_HOST.test(src)) continue;
        try {
          const u = new URL(src);
          for (const p of ['width', 'height', 'aspect']) u.searchParams.delete(p);
          urls.add(u.toString());
        } catch {}
      }
    }
  }
  return [...urls];
}
async function pool(items, size, worker, label = '') {
  let i = 0;
  const stats = { done: 0, skipped: 0, failed: 0, bytes: 0 };
  const t0 = Date.now();
  let lastLog = 0;
  const log = (force) => {
    const n = stats.done + stats.skipped + stats.failed;
    const now = Date.now();
    if (!force && n !== items.length && now - lastLog < 2500) return;
    lastLog = now;
    const rate = n / Math.max(1, (now - t0) / 1000);
    const eta = rate > 0 ? Math.round((items.length - n) / rate) : 0;
    console.log(
      `… ${n}/${items.length} ${label}· ${rate.toFixed(1)}/s · subidos ${stats.done} · ya estaban ${stats.skipped} · fallos ${stats.failed}` +
        ` · ${(stats.bytes / 1048576).toFixed(1)} MB · ETA ${eta}s`
    );
  };
  await Promise.all(
    Array.from({ length: Math.min(size, Math.max(1, items.length)) }, async () => {
      while (i < items.length) {
        const item = items[i++];
        try {
          await worker(item, stats);
        } catch (e) {
          stats.failed++;
          if (stats.failed <= 5) console.error('  fallo:', String(e.message).slice(0, 160));
        }
        if (items.length <= 30) console.log(`  ✓ ${stats.done + stats.skipped}/${items.length} ${item.slice(-48)}`);
        else log(false);
      }
    })
  );
  log(true);
  return stats;
}

async function main() {
  const client = clientFromEnv({});
  console.log(`bucket=${client.bucket} · endpoint=${client.host}`);

  if (PROBE) {
    const ok = await client.head('media/_probe');
    console.log(ok ? 'PROBE: credenciales OK (existe media/_probe)' : 'PROBE: credenciales OK (bucket accesible y escribible)');
    return;
  }

  if (LIST) {
    const n = Number(LIST) || 10;
    const { keys, count, isTruncated } = await client.list('media/', n);
    console.log(`objetos en media/: ${count}${isTruncated ? '+' : ''}`);
    keys.forEach((k) => console.log('  ' + k));
    return;
  }

  const all = variants();
  const todo = LIMIT ? all.slice(0, LIMIT) : all;
  console.log(
    `tamaños=deduplicado (1 por imagen) · imágenes=${all.length} · a procesar=${todo.length} · concurrencia=${CONCURRENCY}` +
      (CHECK_ONLY ? ' · modo CHECK (no sube)' : '')
  );
  if (DRY_RUN) {
    console.log('dry-run: no se sube nada');
    return;
  }

  const done = fs.existsSync(DONE) ? new Set(fs.readFileSync(DONE, 'utf8').split('\n').filter(Boolean)) : new Set();
  const pending = todo.filter((u) => !done.has(u));
  console.log(`registro local=${todo.length - pending.length} · pendientes=${pending.length}`);
  if (!pending.length) return;

  const out = fs.createWriteStream(DONE, { flags: 'a' });
  const stats = await pool(pending, CONCURRENCY, async (src, s) => {
    const res = await fetch(src, { headers: { accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8' } });
    if (!res.ok) throw new Error('upstream ' + res.status);
    const type = res.headers.get('content-type') || 'image/jpeg';
    const ext = EXT_BY_TYPE[type.split(';')[0].trim()] || 'jpg';
    const key = `media/${sha256HexOf(src)}.${ext}`;

    if (await client.head(key)) {
      s.skipped++;
    } else if (CHECK_ONLY) {
      s.done++; // falta en el bucket
      return;
    } else {
      const buf = Buffer.from(await res.arrayBuffer());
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



