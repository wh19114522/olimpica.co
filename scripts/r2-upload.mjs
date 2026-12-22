#!/usr/bin/env node
/**
 * Sube los medios locales (carpeta ./media) al bucket R2 vía API S3,
 * con firma AWS SigV4. No necesita wrangler ni rclone.
 *
 *   $env:R2_ACCESS_KEY_ID="<access key del token R2>"
 *   $env:R2_SECRET_ACCESS_KEY="<secret key del token R2>"
 *   npm run media:upload
 *
 * Requisitos del token: permiso "Object Read & Write" limitado al bucket.
 *
 * Opciones:
 *   --dir ./media            carpeta con archivos ya normalizados
 *   --prefix media/          prefijo de las claves (el Worker lee media/<sha256>.<ext>)
 *   --bucket co-olimpica     nombre del bucket
 *   --account <id>           account id de R2 (por defecto el de este proyecto)
 *   --concurrency 16         subidas en paralelo
 *   --limit N                solo los primeros N (pruebas)
 *   --check                  solo HEAD: informa qué falta, no sube
 *
 * El nombre de cada archivo ya es sha256(URL completa) + extensión, así que la
 * clave final (`media/<hash>.<ext>`) coincide con la que busca functions/api/img.js.
 */
import fs from 'node:fs';
import path from 'node:path';
import { clientFromEnv } from './_r2.mjs';

const argv = process.argv.slice(2);
const flag = (name, def = null) => {
  const i = argv.indexOf(name);
  if (i === -1) return def;
  const v = argv[i + 1];
  return v && !v.startsWith('--') ? v : true;
};

const DIR = path.resolve(String(flag('--dir', './media')));
const PREFIX = String(flag('--prefix', 'media/')).replace(/^\/+/, '');
const BUCKET = String(flag('--bucket', process.env.R2_BUCKET || 'co-olimpica'));
const ACCOUNT = String(flag('--account', process.env.R2_ACCOUNT_ID || 'a0cda7fea203d85fa222e4bbe2f9f7f4'));
const CONCURRENCY = Math.max(1, Number(flag('--concurrency', 16)) || 16);
const LIMIT = Number(flag('--limit', 0)) || 0;
const CHECK_ONLY = Boolean(flag('--check', false));
const AK = process.env.R2_ACCESS_KEY_ID || '';
const SK = process.env.R2_SECRET_ACCESS_KEY || '';

const HOST = `${ACCOUNT}.r2.cloudflarestorage.com`;
const TYPE = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', svg: 'image/svg+xml', mp4: 'video/mp4', webm: 'video/webm' };

const sha256Hex = (b) => crypto.createHash('sha256').update(b).digest('hex');
const hmac = (k, d) => crypto.createHmac('sha256', k).update(d).digest();
const rfc3986 = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());

function sign(method, key, body) {
  const type = TYPE[path.extname(key).slice(1).toLowerCase()] || 'application/octet-stream';
  const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(body || Buffer.alloc(0));
  const canonicalUri = '/' + [BUCKET, ...key.split('/')].map(rfc3986).join('/');
  const headers = { 'content-type': type, host: HOST, 'x-amz-content-sha256': payloadHash, 'x-amz-date': amzDate };
  const names = Object.keys(headers).sort();
  const canonicalHeaders = names.map((n) => `${n}:${headers[n]}\n`).join('');
  const signedHeaders = names.join(';');
  const canonicalRequest = [method, canonicalUri, '', canonicalHeaders, signedHeaders, payloadHash].join('\n');
  const scope = `${dateStamp}/auto/s3/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256Hex(canonicalRequest)].join('\n');
  let k = hmac('AWS4' + SK, dateStamp);
  k = hmac(k, 'auto');
  k = hmac(k, 's3');
  k = hmac(k, 'aws4_request');
  const signature = crypto.createHmac('sha256', k).update(stringToSign).digest('hex');
  return {
    url: `https://${HOST}${canonicalUri}`,
    headers: {
      ...headers,
      authorization: `AWS4-HMAC-SHA256 Credential=${AK}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    },
  };
}

async function head(key) {
  const { url, headers } = sign('HEAD', key);
  const res = await fetch(url, { method: 'HEAD', headers });
  return res.status === 200;
}

async function put(key, body) {
  const { url, headers } = sign('PUT', key, body);
  const res = await fetch(url, { method: 'PUT', headers, body });
  if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 160)}`);
}

async function main() {
  if (!AK || !SK) {
    console.error('Faltan credenciales: define R2_ACCESS_KEY_ID y R2_SECRET_ACCESS_KEY (token R2 con Object Read & Write).');
    process.exit(1);
  }
  if (!fs.existsSync(DIR)) {
    console.error(`No existe ${DIR}. Si no quieres llenar el disco, usa la siembra directa: npm run media:seed -- --probe  (o npm run media:mirror para pasar por disco)`);
    process.exit(1);
  }
  const files = fs
    .readdirSync(DIR)
    .filter((f) => /\.(jpg|jpeg|png|webp|gif|avif|svg|mp4|webm)$/i.test(f))
    .slice(0, LIMIT || undefined);
  console.log(`bucket=${BUCKET} prefijo=${PREFIX} archivos=${files.length} concurrencia=${CONCURRENCY}`);

  let i = 0;
  let uploaded = 0;
  let skipped = 0;
  let failed = 0;
  const t0 = Date.now();

  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (i < files.length) {
        const name = files[i++];
        const key = PREFIX + name;
        try {
          if (await head(key)) {
            skipped++;
          } else if (CHECK_ONLY) {
            failed++; // sólo informativo: falta en el bucket
          } else {
            await put(key, fs.readFileSync(path.join(DIR, name)));
            uploaded++;
          }
        } catch (e) {
          failed++;
          if (failed <= 5) console.error('fallo', key, e.message);
        }
        if ((uploaded + skipped + failed) % 200 === 0) {
          const rate = (uploaded + skipped + failed) / ((Date.now() - t0) / 1000);
          console.log(`… ${uploaded + skipped + failed}/${files.length} · ${rate.toFixed(1)}/s · subidos ${uploaded} · ya estaban ${skipped} · fallos ${failed}`);
        }
      }
    })
  );

  console.log(`${CHECK_ONLY ? 'revisión' : 'subida'} terminada: subidos ${uploaded} · ya estaban ${skipped} · fallos ${failed} · ${files.length} revisados`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

