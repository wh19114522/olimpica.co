#!/usr/bin/env node
/**
 * Deja en R2 UNA sola copia por imagen y borra las variantes repetidas.
 *
 * Contexto: el CDN original ignora `?width/height/aspect` (devuelve los mismos
 * bytes), así que sembrar 10 variantes por imagen infla el bucket ~10×. Aquí se
 * calcula el conjunto de claves válidas (URL canónica) y se eliminan las demás.
 *
 *   npm run r2:prune -- --dry-run          # cuántos objetos sobran y cuánto libera
 *   npm run r2:prune -- --yes              # borra de verdad
 *   npm run r2:prune -- --yes --concurrency 24
 *
 * Requiere R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY con permiso Object Read &
 * Write (y List) sobre el bucket.
 */
import fs from 'node:fs';
import path from 'node:path';
import { clientFromEnv, sha256HexOf } from './_r2.mjs';

const argv = process.argv.slice(2);
const flag = (name, def = null) => {
  const i = argv.indexOf(name);
  if (i === -1) return def;
  const v = argv[i + 1];
  return v && !v.startsWith('--') ? v : true;
};

const DRY = !flag('--yes', false);
const CONCURRENCY = Math.max(1, Number(flag('--concurrency', 16)) || 16);
const PREFIX = 'media/';
const VOLATILE = ['width', 'height', 'aspect'];

const stripParams = (u) => {
  const x = new URL(u);
  for (const p of VOLATILE) x.searchParams.delete(p);
  return x.toString();
};

/** claves que SÍ deben existir: media/<sha256(url canónica)> */
function keepHashes() {
  const set = new Set();
  for (const f of fs.readdirSync('public/data/p')) {
    const data = JSON.parse(fs.readFileSync(path.join('public/data/p', f), 'utf8'));
    for (const id of Object.keys(data)) {
      for (const src of data[id].im || []) {
        if (!/^https?:/.test(src)) continue;
        try {
          set.add(sha256HexOf(stripParams(src)));
        } catch {}
      }
    }
  }
  return set;
}


async function main() {
  const client = clientFromEnv({});
  console.log(`bucket=${client.bucket}`);

  const keep = keepHashes();
  console.log(`claves válidas (una por imagen): ${keep.size}`);

  process.stdout.write('listando objetos… ');
  const objects = [];
  let token = null;
  do {
    const page = await client.listPage(PREFIX, token);
    objects.push(...page.items);
    token = page.nextToken;
    process.stdout.write(`\rlistando objetos… ${objects.length}`);
  } while (token);
  console.log(`\nobjetos en ${PREFIX}: ${objects.length}`);

  const extra = [];
  const extraKeys = new Set();
  let keepBytes = 0;
  let dropBytes = 0;
  for (const o of objects) {
    const hash = o.key.slice(PREFIX.length).split('.')[0];
    if (keep.has(hash)) {
      keepBytes += o.size;
    } else {
      extra.push(o);
      extraKeys.add(o.key);
      dropBytes += o.size;
    }
  }

  console.log(`sobran: ${extra.length} objetos · liberan ${(dropBytes / 1048576).toFixed(1)} MB`);
  console.log(`quedarían: ${objects.length - extra.length} objetos · ${(keepBytes / 1048576).toFixed(1)} MB`);

  if (DRY) {
    console.log('\nDRY-RUN: no se borra nada. Repite con --yes para eliminar.');
    return;
  }
  if (!extra.length) return;

  let i = 0;
  let deleted = 0;
  let failed = 0;
  const t0 = Date.now();
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (i < extra.length) {
        const o = extra[i++];
        try {
          await client.remove(o.key);
          deleted++;
        } catch (e) {
          failed++;
          if (failed <= 5) console.error('fallo', o.key, String(e.message).slice(0, 120));
        }
        if ((deleted + failed) % 2000 === 0) {
          const rate = (deleted + failed) / ((Date.now() - t0) / 1000);
          console.log(`… ${deleted + failed}/${extra.length} · ${rate.toFixed(0)}/s · borrados ${deleted} · fallos ${failed}`);
        }
      }
    })
  );
  console.log(`fin: borrados ${deleted} · fallos ${failed} · liberados ~${(dropBytes / 1048576).toFixed(1)} MB`);
}

main().catch((e) => {
  console.error('ERROR:', e.message);
  process.exit(1);
});

