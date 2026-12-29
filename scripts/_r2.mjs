/**
 * Cliente mínimo S3 para Cloudflare R2 (firma AWS SigV4 con WebCrypto).
 * Usado por `r2-upload.mjs` (sube archivos locales) y `r2-seed.mjs`
 * (trae las imágenes del catálogo y las guarda directo en el bucket).
 *
 * Credenciales por variables de entorno:
 *   R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY
 *   R2_ACCOUNT_ID (def. a0cda7fea203d85fa222e4bbe2f9f7f4), R2_BUCKET (def. co-olimpica)
 */
import crypto from 'node:crypto';

export const TYPE_BY_EXT = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
  svg: 'image/svg+xml',
  mp4: 'video/mp4',
  webm: 'video/webm',
};

export const EXT_BY_TYPE = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'image/svg+xml': 'svg',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
};

const sha256Hex = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const hmac = (key, data) => crypto.createHmac('sha256', key).update(data).digest();
const rfc3986 = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());

const escapeXml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function makeClient({ account, bucket, accessKey, secretKey }) {
  const host = `${account}.r2.cloudflarestorage.com`;

  function sign(method, key, body, contentType, query, rootLevel, bucketOverride, extraHeaders) {
    const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);
    const payloadHash = sha256Hex(body || Buffer.alloc(0));
    const bk = bucketOverride || bucket;
    const segments = rootLevel ? [] : key ? [bk, ...key.split('/')] : [bk];
    const canonicalUri = '/' + segments.map(rfc3986).join('/');
    const canonicalQuery = Object.keys(query || {})
      .sort()
      .map((k) => rfc3986(k) + '=' + rfc3986(String(query[k]))).join('&');
    const headers = {
      'content-type': contentType || 'application/octet-stream',
      host,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      ...(extraHeaders || {}),
    };
    const names = Object.keys(headers).sort();
    const canonicalHeaders = names.map((n) => `${n}:${headers[n]}\n`).join('');
    const signedHeaders = names.join(';');
    const canonicalRequest = [method, canonicalUri, canonicalQuery, canonicalHeaders, signedHeaders, payloadHash].join('\n');
    const scope = `${dateStamp}/auto/s3/aws4_request`;
    const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256Hex(canonicalRequest)].join('\n');
    let k = hmac('AWS4' + secretKey, dateStamp);
    k = hmac(k, 'auto');
    k = hmac(k, 's3');
    k = hmac(k, 'aws4_request');
    const signature = crypto.createHmac('sha256', k).update(stringToSign).digest('hex');
    return {
      url: `https://${host}${canonicalUri}`,
      headers: {
        ...headers,
        authorization: `AWS4-HMAC-SHA256 Credential=${accessKey}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
      },
    };
  }

  return {
    bucket,
    host,
    async head(key) {
      const { url, headers } = sign('HEAD', key);
      const res = await fetch(url, { method: 'HEAD', headers });
      if (res.status === 403 || res.status === 401) throw new Error('credenciales rechazadas (403/401): revisa Access Key / Secret y el permiso del token al bucket');
      return res.status === 200;
    },
    /** Lista objetos (ListObjectsV2) — para verificar sin wrangler ni rclone */
    async list(prefix = 'media/', max = 20) {
      const { url, headers } = sign('GET', '', '', undefined, { 'list-type': '2', prefix, 'max-keys': String(max) });
      const res = await fetch(url, { headers });
      if (!res.ok) {
        const detail = (await res.text()).slice(0, 200);
        throw new Error(`list falló: ${res.status} ${detail}`);
      }
      const xml = await res.text();
      const keys = [...xml.matchAll(/<Key>([^<]+)<\/Key>/g)].map((m) => m[1]);
      const count = (xml.match(/<KeyCount>(\d+)<\/KeyCount>/) || [])[1] || String(keys.length);
      return { keys, count: Number(count), isTruncated: /<IsTruncated>true<\/IsTruncated>/.test(xml), nextToken: (xml.match(/<NextContinuationToken>([^<]+)<\/NextContinuationToken>/) || [])[1] || null };
    },
    /** Lista todos los buckets de la cuenta (requiere token a nivel de cuenta) */
    async listBuckets() {
      const { url, headers } = sign('GET', '', '', undefined, {}, true);
      const res = await fetch(url, { headers });
      if (!res.ok) {
        const detail = (await res.text()).slice(0, 160);
        throw new Error('listBuckets ' + res.status + ': ' + detail);
      }
      const xml = await res.text();
      return [...xml.matchAll(/<Name>([^<]+)<\/Name>/g)].map((m) => m[1]);
    },
    /** Recorre un bucket y devuelve {objects, bytes} (paginado, 1000 por página) */
    async usage(bucketName, onPage) {
      let token = null;
      let objects = 0;
      let bytes = 0;
      do {
        const query = { 'list-type': '2', 'max-keys': '1000' };
        if (token) query['continuation-token'] = token;
        const { url, headers } = sign('GET', '', '', undefined, query, false, bucketName);
        const res = await fetch(url, { headers });
        if (!res.ok) throw new Error('usage ' + res.status + ': ' + (await res.text()).slice(0, 160));
        const xml = await res.text();
        for (const m of xml.matchAll(/<Contents>[\s\S]*?<Key>([^<]+)<\/Key>[\s\S]*?<Size>(\d+)<\/Size>[\s\S]*?<\/Contents>/g)) {
          objects++;
          bytes += Number(m[2]);
        }
        token = (xml.match(/<NextContinuationToken>([^<]+)<\/NextContinuationToken>/) || [])[1] || null;
        if (onPage) onPage({ objects, bytes });
      } while (token);
      return { objects, bytes };
    },
    /** Una página de ListObjectsV2 con tamaños: { items:[{key,size}], nextToken } */
    async listPage(prefix = '', token = null, max = 1000) {
      const query = { 'list-type': '2', 'max-keys': String(max) };
      if (prefix) query.prefix = prefix;
      if (token) query['continuation-token'] = token;
      const { url, headers } = sign('GET', '', '', undefined, query);
      const res = await fetch(url, { headers });
      if (!res.ok) throw new Error('list ' + res.status + ': ' + (await res.text()).slice(0, 160));
      const xml = await res.text();
      const items = [...xml.matchAll(/<Contents>[\s\S]*?<Key>([^<]+)<\/Key>[\s\S]*?<Size>(\d+)<\/Size>[\s\S]*?<\/Contents>/g)].map((m) => ({ key: m[1], size: Number(m[2]) }));
      const nextToken = (xml.match(/<NextContinuationToken>([^<]+)<\/NextContinuationToken>/) || [])[1] || null;
      return { items, nextToken };
    },
    /**
     * Borra hasta 1000 claves por petición (DeleteObjects). Pensado para no
     * acercarse a los límites de Cloudflare: 1 petición por cada 1000 objetos,
     * con reintentos y backoff ante 429/500/503.
     */
    async removeMany(keys) {
      if (!keys.length) return { deleted: 0, errors: 0 };
      const body = Buffer.from(
        '<?xml version="1.0" encoding="UTF-8"?><Delete><Quiet>true</Quiet>' +
          keys.map((k) => `<Object><Key>${escapeXml(k)}</Key></Object>`).join('') +
          '</Delete>',
        'utf8'
      );
      const md5 = crypto.createHash('md5').update(body).digest('base64');

      for (let attempt = 0; attempt < 6; attempt++) {
        const { url, headers } = sign('POST', '', body, 'application/xml', { delete: '' }, false, null, { 'content-md5': md5 });
        const res = await fetch(url, { method: 'POST', headers, body });
        if (res.status === 429 || res.status >= 500) {
          const wait = 400 * Math.pow(2, attempt) + Math.random() * 300;
          await new Promise((r) => setTimeout(r, wait));
          continue;
        }
        if (!res.ok) throw new Error('deleteMany ' + res.status + ': ' + (await res.text()).slice(0, 200));
        const xml = await res.text();
        const errors = [...xml.matchAll(/<Error>[\s\S]*?<\/Error>/g)].length;
        return { deleted: keys.length - errors, errors };
      }
      throw new Error('deleteMany: demasiados reintentos (429/5xx)');
    },
    /** Borra un objeto (DeleteObject no se cobra) */
    async remove(key) {
      const { url, headers } = sign('DELETE', key);
      const res = await fetch(url, { method: 'DELETE', headers });
      if (!(res.ok || res.status === 404)) throw new Error('delete ' + res.status + ': ' + (await res.text()).slice(0, 160));
    },
    async put(key, body, contentType) {
      const type = contentType || TYPE_BY_EXT[key.split('.').pop().toLowerCase()] || 'application/octet-stream';
      const { url, headers } = sign('PUT', key, body, type);
      const res = await fetch(url, { method: 'PUT', headers, body });
      if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 200)}`);
    },
  };
}

export function clientFromEnv(overrides = {}) {
  const accessKey = process.env.R2_ACCESS_KEY_ID || '';
  const secretKey = process.env.R2_SECRET_ACCESS_KEY || '';
  if (!accessKey || !secretKey) {
    throw new Error('Faltan R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY (R2 → Manage R2 API Tokens → Object Read & Write, solo bucket co-olimpica).');
  }
  return makeClient({
    account: overrides.account || process.env.R2_ACCOUNT_ID || 'a0cda7fea203d85fa222e4bbe2f9f7f4',
    bucket: overrides.bucket || process.env.R2_BUCKET || 'co-olimpica',
    accessKey,
    secretKey,
  });
}

export const sha256HexOf = sha256Hex;



