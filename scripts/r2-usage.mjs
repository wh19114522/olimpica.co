#!/usr/bin/env node
/**
 * Calcula cuánto ocupa cada bucket R2 y si el total entra en la capa gratuita.
 *
 *   npm run r2:usage                       # todos los buckets de la cuenta
 *   npm run r2:usage -- --bucket co-olimpica
 *   npm run r2:usage -- --json
 *
 * Requiere un token R2 a nivel de cuenta (Object Read) para listar todos los
 * buckets; si el token está limitado a un bucket, usa --bucket.
 *
 * Ojo: las operaciones Class A / Class B del mes NO se pueden leer por S3 API;
 * eso se mira en Dashboard → R2 → Overview (o Billing → Usage).
 */
import { clientFromEnv } from './_r2.mjs';

const argv = process.argv.slice(2);
const flag = (name, def = null) => {
  const i = argv.indexOf(name);
  if (i === -1) return def;
  const v = argv[i + 1];
  return v && !v.startsWith('--') ? v : true;
};

const ONLY = flag('--bucket', null);
const AS_JSON = Boolean(flag('--json', false));
const FREE_GB = 10;
const PRICE_GB = Number(process.env.R2_PRICE_GB || 0.0185); // Standard a partir de 2027-01-01
const GB = 1024 ** 3;

async function main() {
  const client = clientFromEnv({});

  let buckets;
  if (ONLY) {
    buckets = [String(ONLY)];
  } else {
    try {
      buckets = await client.listBuckets();
    } catch (e) {
      console.error(String(e.message));
      console.error('Si tu token está limitado a un bucket, usa: npm run r2:usage -- --bucket <nombre>');
      process.exit(1);
    }
  }

  const rows = [];
  for (const b of buckets) {
    process.stderr.write(`midiendo ${b} … `);
    try {
      const { objects, bytes } = await client.usage(b);
      rows.push({ bucket: b, objects, bytes, gb: bytes / GB });
      process.stderr.write(`${objects} objetos · ${(bytes / GB).toFixed(2)} GB\n`);
    } catch (e) {
      rows.push({ bucket: b, error: String(e.message).slice(0, 120) });
      process.stderr.write(`error: ${String(e.message).slice(0, 80)}\n`);
    }
  }

  const ok = rows.filter((r) => !r.error);
  const totalBytes = ok.reduce((a, r) => a + r.bytes, 0);
  const totalGb = totalBytes / GB;
  const billableGb = Math.max(0, Math.ceil(totalGb) - FREE_GB);
  const cost = billableGb * PRICE_GB;

  if (AS_JSON) {
    console.log(JSON.stringify({ rows, totalBytes, totalGb, billableGb, cost }, null, 1));
    return;
  }

  console.log('\nBUCKET                     OBJETOS        GB');
  for (const r of rows) {
    if (r.error) console.log(`${r.bucket.padEnd(24)} ERROR         ${r.error}`);
    else console.log(`${r.bucket.padEnd(24)} ${String(r.objects).padStart(9)} ${r.gb.toFixed(2).padStart(9)}`);
  }
  console.log('─'.repeat(46));
  console.log(`TOTAL${' '.repeat(20)}${String(ok.reduce((a, r) => a + r.objects, 0)).padStart(9)} ${totalGb.toFixed(2).padStart(9)}`);
  console.log(`\nCapa gratuita: ${FREE_GB} GB-mes (compartida por todos los buckets)`);
  console.log(`Consumo del mes: ${totalGb.toFixed(2)} GB · facturable: ${billableGb} GB (redondeo hacia arriba)`);
  console.log(`Coste de almacenamiento estimado: $${cost.toFixed(2)} / mes  (@ $${PRICE_GB}/GB-mes)`);
  console.log('\nClass A (escrituras) y Class B (lecturas) del mes: revisar Dashboard → R2 → Overview.');
}

main().catch((e) => {
  console.error('ERROR:', e.message);
  process.exit(1);
});
