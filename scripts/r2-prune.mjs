#!/usr/bin/env node
/**
 * Borra de R2 las copias redundantes de imágenes y deja UNA por imagen.
 *
 * Motivo: el CDN original ignora `?width/height/aspect` (devuelve los mismos
 * bytes), así que sembrar variantes por tamaño multiplicaba el espacio ×10.
 *
 *   npm run r2:prune -- --dry-run                 # solo cuenta (no borra)
 *   npm run r2:prune -- --yes                     # borra (lotes de 1000)
 *   npm run r2:prune -- --yes --concurrency 2 --sleep 120
 *
 * Ritmo pensado para no rozar los límites de Cloudflare:
 *   · ListObjectsV2: 1 petición por cada 1000 objetos
 *   · DeleteObjects: 1 petición por cada 1000 claves (batch API)
 *   · concurrencia 2 por defecto + pausa entre lotes + backoff en 429/5xx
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
const CONCURRENCY = Math.max(1, Number(flag('--concurrency', 2)) || 2);
const SLEEP = Math.max(0, Number(flag('--sleep', 120)) || 0);
const PREFIX = 'media/';
const VOLATILE = ['width', 'height', 'aspect'];

const stripParams = (u) => {
  const x = new URL(u);
  for (const p of VOLATILE) x.searchParams.delete(p);
  return x.toString();
};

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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const client = clientFromEnv({});
  console.log(`bucket=${client.bucket} · destino prefijo=${PREFIX}`);

  const keep = keepHashes();
  console.log(`imágenes únicas (clave canónica): ${keep.size}`);

  let token = null;
  let scanned = 0;
  let kept = 0;
  let keptBytes = 0;
  let extraCount = 0;
  let extraBytes = 0;
  let deleted = 0;
  let errors = 0;
  let batches = 0;
  const t0 = Date.now();

  do {
    const page = await client.listPage(PREFIX, token);
    token = page.nextToken;
    scanned += page.items.length;

    const extra = [];
    for (const o of page.items) {
      const hash = o.key.slice(PREFIX.length).split('.')[0];
      if (keep.has(hash)) {
        kept++;
        keptBytes += o.size;
      } else {
        extra.push(o.key);
        extraCount++;
        extraBytes += o.size;
      }
    }

    if (!DRY && extra.length) {
      for (let i = 0; i < extra.length; i += 1000) {
        const batch = extra.slice(i, i + 1000);
        while (true) {
          // 2 lotes simultáneos como máximo
          if (batches >= CONCURRENCY) {
            await sleep(50);
            continue;
          }
          batches++;
          break;
        }
        client
          .removeMany(batch)
          .then((r) => {
            deleted += r.deleted;
            errors += r.errors;
          })
          .catch((e) => {
            errors += batch.length;
            console.error('\n  fallo lote:', String(e.message).slice(0, 140));
          })
          .finally(() => {
            batches--;
          });
        await sleep(SLEEP);
      }
      // deja que se vacíe la cola antes de pedir otra página
      while (batches > 0) await sleep(100);
    }

    const rate = scanned / Math.max(1, (Date.now() - t0) / 1000);
    process.stdout.write(
      `\r… escaneados ${scanned} · sobran ${extraCount} · borrados ${deleted} · fallos ${errors} · ${rate.toFixed(0)} obj/s`
    );
  } while (token);

  console.log('\n');
  console.log(`objetos en ${PREFIX}: ${scanned}`);
  console.log(`se quedan: ${kept} · ${(keptBytes / 1048576).toFixed(1)} MB`);
  console.log(`sobran   : ${extraCount} · ${(extraBytes / 1048576).toFixed(1)} MB`);
  if (DRY) {
    console.log('\nDRY-RUN: no se borró nada. Repite con --yes para eliminar.');
    return;
  }
  console.log(`borrados : ${deleted} · fallos ${errors}`);
  console.log(`final estimado: ${(keptBytes / 1048576).toFixed(1)} MB (${kept} objetos)`);
}

main().catch((e) => {
  console.error('ERROR:', e.message);
  process.exit(1);
});
