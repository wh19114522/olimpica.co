#!/usr/bin/env node
/**
 * Deja el bucket con UNA imagen por objeto canónico y borra el resto.
 *
 * Contexto: las primeras siembras guardaron una copia por cada variante de
 * tamaño (`?width=…`), aunque el CDN devuelve siempre los mismos bytes. Eso
 * infló el bucket ×10 y además esas claves ya no coinciden con las que busca
 * `functions/api/img.js` (que usa la URL canónica, sin width/height/aspect).
 *
 * Estrategia segura (por defecto con --rekey):
 *   1. lista todos los objetos de media/
 *   2. por cada imagen, elige UNA copia existente y la **copia server-side**
 *      a la clave canónica (no descarga ni sube bytes)
 *   3. solo cuando la clave canónica está creada, borra las copias viejas
 *
 *   npm run r2:prune -- --rekey --dry-run     # qué haría (no toca nada)
 *   npm run r2:prune -- --rekey --yes         # ejecuta copias + borrado
 *
 * Ritmo conservador: concurrencia 4, DeleteObjects de 1000 en 1000, backoff
 * ante 429/5xx, y pausa entre lotes.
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
const REKEY = Boolean(flag('--rekey', false));
const ALLOW_EMPTY = Boolean(flag('--allow-empty', false));
const NO_COPY = Boolean(flag('--no-copy', false)); // no renombra: borra variantes y deja solo las canónicas ya existentes
const CONCURRENCY = Math.max(1, Number(flag('--concurrency', 4)) || 4);
const SLEEP = Math.max(0, Number(flag('--sleep', 100)) || 0);
const PREFIX = 'media/';

/* anchos que llegaron a sembrarse en algún momento */
const WIDTHS = [96, 124, 160, 168, 220, 240, 300, 320, 360, 400, 420, 480, 500, 600, 640, 700, 800, 900, 1000, 1200];
const BOX = new Set([168, 96, 124, 300]);

const stripParams = (u) => {
  const x = new URL(u);
  for (const p of ['width', 'height', 'aspect']) x.searchParams.delete(p);
  return x.toString();
};

/** canónico y todas las variantes que pudo haber generado el seed antiguo */
function buildIndex() {
  const canonical = new Set();
  const variantToCanonical = new Map();
  for (const f of fs.readdirSync('public/data/p')) {
    const data = JSON.parse(fs.readFileSync(path.join('public/data/p', f), 'utf8'));
    for (const id of Object.keys(data)) {
      for (const src of data[id].im || []) {
        if (!/^https?:/.test(src)) continue;
        let base;
        try {
          base = stripParams(src);
        } catch {
          continue;
        }
        const canonHash = sha256HexOf(base);
        canonical.add(canonHash);
        const sep = base.includes('?') ? '&' : '?';
        for (const w of WIDTHS) {
          variantToCanonical.set(sha256HexOf(`${base}${sep}width=${w}`), canonHash);
          if (BOX.has(w)) variantToCanonical.set(sha256HexOf(`${base}${sep}width=${w}&height=${w}&aspect=true`), canonHash);
        }
      }
    }
  }
  return { canonical, variantToCanonical };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function pool(items, size, worker, label) {
  let i = 0;
  const st = { ok: 0, fail: 0 };
  const t0 = Date.now();
  await Promise.all(
    Array.from({ length: Math.min(size, Math.max(1, items.length)) }, async () => {
      while (i < items.length) {
        const it = items[i++];
        try {
          await worker(it);
          st.ok++;
        } catch (e) {
          st.fail++;
          if (st.fail <= 5) console.error('\n  fallo:', String(e.message).slice(0, 160));
        }
        if ((st.ok + st.fail) % 500 === 0) {
          const rate = (st.ok + st.fail) / ((Date.now() - t0) / 1000);
          process.stdout.write(`\r${label} ${st.ok + st.fail}/${items.length} · ${rate.toFixed(0)}/s · fallos ${st.fail}   `);
        }
      }
    })
  );
  process.stdout.write('\n');
  return st;
}

async function main() {
  const client = clientFromEnv({});
  console.log(`bucket=${client.bucket} · prefijo=${PREFIX}${DRY ? ' · DRY-RUN' : ''}`);

  const { canonical, variantToCanonical } = buildIndex();
  console.log(`imágenes canónicas esperadas: ${canonical.size} · variantes conocidas: ${variantToCanonical.size}`);

  const objects = [];
  let token = null;
  do {
    const page = await client.listPage(PREFIX, token);
    objects.push(...page.items);
    token = page.nextToken;
    process.stdout.write(`\rlistando… ${objects.length}`);
  } while (token);
  console.log(`\nobjetos en ${PREFIX}: ${objects.length}`);

  const presentCanonical = new Set();
  const toCopy = [];
  const toDelete = [];
  let unknown = 0;

  for (const o of objects) {
    const name = o.key.slice(PREFIX.length);
    const dot = name.lastIndexOf('.');
    const hash = dot > 0 ? name.slice(0, dot) : name;
    const ext = dot > 0 ? name.slice(dot + 1) : 'jpg';
    if (canonical.has(hash)) {
      presentCanonical.add(hash);
      continue;
    }
    const canon = variantToCanonical.get(hash);
    if (canon) {
      toCopy.push({ src: o.key, dest: `${PREFIX}${canon}.${ext}` });
      toDelete.push(o.key);
    } else {
      unknown++;
      toDelete.push(o.key);
    }
  }

  const hashOfKey = (k) => k.slice(PREFIX.length).split('.')[0];
  const byDest = new Map();
  for (const c of toCopy) if (!byDest.has(c.dest)) byDest.set(c.dest, c);
  const needCopy = NO_COPY ? [] : [...byDest.values()].filter((c) => !presentCanonical.has(hashOfKey(c.dest)));
  const finalObjects = presentCanonical.size + needCopy.length;
  console.log(`canónicas ya presentes: ${presentCanonical.size}`);
  console.log(`imágenes a renombrar  : ${needCopy.length}  (una copia por imagen)`);
  console.log(`objetos a borrar      : ${toDelete.length}${unknown ? ` (de los cuales desconocidos: ${unknown})` : ''}`);
  console.log(`quedarían             : ${finalObjects} objetos`);

  if (!REKEY && presentCanonical.size === 0 && !ALLOW_EMPTY) {
    console.error('\nABORTADO: no hay ninguna clave canónica y no se pidió --rekey.');
    console.error('Ejecuta con --rekey para renombrar una copia por imagen antes de borrar.');
    process.exit(2);
  }
  if (DRY) {
    console.log('\nDRY-RUN: no se copió ni se borró nada.');
    return;
  }

  if (needCopy.length) {
    console.log('\n== Paso 1: renombrar (CopyObject) ==');
    const st = await pool(needCopy, CONCURRENCY, async (c) => client.copy(c.src, c.dest), 'copiados');
    console.log(`copiados ${st.ok} · fallos ${st.fail}`);
    if (st.fail) {
      console.error('Hay copias fallidas: no se borra nada para no perder imágenes.');
      process.exit(1);
    }
  }

  console.log('\n== Paso 2: borrar copias viejas ==');
  let deleted = 0;
  let errors = 0;
  for (let i = 0; i < toDelete.length; i += 1000) {
    const batch = toDelete.slice(i, i + 1000);
    try {
      const r = await client.removeMany(batch);
      deleted += r.deleted;
      errors += r.errors;
    } catch (e) {
      errors += batch.length;
      console.error('\n  lote fallido:', String(e.message).slice(0, 140));
    }
    process.stdout.write(`\rborrados ${deleted}/${toDelete.length} · fallos ${errors}`);
    await sleep(SLEEP);
  }
  console.log(`\nborrados ${deleted} · fallos ${errors}`);
  console.log(`estado final esperado: ${presentCanonical.size + needCopy.length} objetos`);
}

main().catch((e) => {
  console.error('ERROR:', e.message);
  process.exit(1);
});


