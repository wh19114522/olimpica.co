/**
 * Cliente mínimo S3 para Cloudflare R2 (firma AWS SigV4 con Node crypto).
 *
 * Particularidad de R2: las operaciones a nivel de bucket (ListObjectsV2,
 * DeleteObjects) se firman con o sin barra final según el despliegue; aquí se
 * prueba una forma y, si R2 responde `SignatureDoesNotMatch`, se cambia sola.
 *
 * Credenciales por entorno: R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY,
 * R2_ACCOUNT_ID (def. a0cda7fea203d85fa222e4bbe2f9f7f4), R2_BUCKET (def. co-olimpica)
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
  let bucketSlash = true; // se ajusta sola si R2 discrepa

  function sign(method, key, body, contentType, query, opts = {}) {
    const { root = false, bucketName = null, noSlash = false, extraHeaders = null } = opts;
    const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);
    const payloadHash = sha256Hex(body || Buffer.alloc(0));
    const bk = bucketName || bucket;

    let canonicalUri;
    if (root) canonicalUri = '/';
    else if (key) canonicalUri = '/' + [bk, ...key.split('/')].map(rfc3986).join('/');
    else canonicalUri = '/' + rfc3986(bk) + (bucketSlash && !noSlash ? '/' : '');

    const canonicalQuery = Object.keys(query || {})
      .sort()
      .map((k) => rfc3986(k) + '=' + rfc3986(String(query[k])))
      .join('&');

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
      url: `https://${host}${canonicalUri}` + (canonicalQuery ? '?' + canonicalQuery : ''),
      headers: {
        ...headers,
        authorization: `AWS4-HMAC-SHA256 Credential=${accessKey}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
      },
    };
  }

  /** fetch firmado con reintento automático si R2 espera otra forma de ruta */
  async function send(method, key, body, contentType, query, opts = {}) {
    const init = (signed) => {
      const out = { method, headers: signed.headers };
      if (method !== 'GET' && method !== 'HEAD' && body !== undefined && body !== '') out.body = body;
      return [signed.url, out];
    };
    const first = sign(method, key, body, contentType, query, opts);
    let res = await fetch(...init(first));
    if (res.status === 403) {
      const txt = await res.clone().text();
      if (/SignatureDoesNotMatch/i.test(txt)) {
        bucketSlash = !bucketSlash;
        const alt = sign(method, key, body, contentType, query, { ...opts, noSlash: !opts.noSlash });
        res = await fetch(...init(alt));
      }
    }
    return res;
  }

  return {
    bucket,
    host,

    async head(key) {
      const s = sign('HEAD', key);
      const res = await fetch(s.url, { method: 'HEAD', headers: s.headers });
      if (res.status === 403 || res.status === 401) {
        throw new Error('credenciales rechazadas (403/401): revisa Access Key / Secret y el permiso del token al bucket');
      }
      return res.status === 200;
    },

    async put(key, body, contentType) {
      const type = contentType || TYPE_BY_EXT[key.split('.').pop().toLowerCase()] || 'application/octet-stream';
      const s = sign('PUT', key, body, type);
      const res = await fetch(s.url, { method: 'PUT', headers: s.headers, body });
      if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 200)}`);
    },

    /** Copia server-side (CopyObject) con reintentos ante fallos de red */
    async copy(srcKey, destKey) {
      const source = '/' + bucket + '/' + srcKey.split('/').map(rfc3986).join('/');
      let lastErr = null;
      for (let attempt = 0; attempt < 4; attempt++) {
        try {
          const s = sign('PUT', destKey, '', undefined, {}, { extraHeaders: { 'x-amz-copy-source': source } });
          const res = await fetch(s.url, { method: 'PUT', headers: s.headers });
          if (res.ok) return;
          if (res.status === 429 || res.status >= 500) {
            lastErr = new Error('copy ' + res.status);
          } else {
            throw new Error('copy ' + res.status + ': ' + (await res.text()).slice(0, 160));
          }
        } catch (e) {
          lastErr = e;
          if (/^copy 4\d\d/.test(String(e.message)) && !/429/.test(String(e.message))) throw e;
        }
        await new Promise((r) => setTimeout(r, 300 * Math.pow(2, attempt) + Math.random() * 200));
      }
      throw lastErr || new Error('copy falló');
    },

    async remove(key) {
      const s = sign('DELETE', key);
      const res = await fetch(s.url, { method: 'DELETE', headers: s.headers });
      if (!(res.ok || res.status === 404)) throw new Error('delete ' + res.status + ': ' + (await res.text()).slice(0, 160));
    },

    /** Una página de ListObjectsV2 con tamaños: { items:[{key,size}], nextToken } */
    async listPage(prefix = '', token = null, max = 1000, bucketName = null) {
      const query = { 'list-type': '2', 'max-keys': String(max) };
      if (prefix) query.prefix = prefix;
      if (token) query['continuation-token'] = token;
      const res = await send('GET', '', '', undefined, query, { bucketName });
      if (!res.ok) throw new Error('list ' + res.status + ': ' + (await res.text()).slice(0, 200));
      const xml = await res.text();
      const items = [...xml.matchAll(/<Contents>[\s\S]*?<Key>([^<]+)<\/Key>[\s\S]*?<Size>(\d+)<\/Size>[\s\S]*?<\/Contents>/g)].map((m) => ({
        key: m[1],
        size: Number(m[2]),
      }));
      const nextToken = (xml.match(/<NextContinuationToken>([^<]+)<\/NextContinuationToken>/) || [])[1] || null;
      return { items, nextToken };
    },

    /** Lista de claves (compatibilidad con versiones anteriores) */
    async list(prefix = 'media/', max = 20) {
      const { items } = await this.listPage(prefix, null, max);
      return { keys: items.map((i) => i.key), count: items.length, isTruncated: items.length === max };
    },

    /** Lista todos los buckets de la cuenta (token a nivel de cuenta) */
    async listBuckets() {
      const res = await send('GET', '', '', undefined, {}, { root: true });
      if (!res.ok) throw new Error('listBuckets ' + res.status + ': ' + (await res.text()).slice(0, 160));
      const xml = await res.text();
      return [...xml.matchAll(/<Name>([^<]+)<\/Name>/g)].map((m) => m[1]);
    },

    /** Recorre un bucket y devuelve {objects, bytes} */
    async usage(bucketName, onPage) {
      let token = null;
      let objects = 0;
      let bytes = 0;
      do {
        const page = await this.listPage('', token, 1000, bucketName);
        for (const it of page.items) {
          objects++;
          bytes += it.size;
        }
        token = page.nextToken;
        if (onPage) onPage({ objects, bytes });
      } while (token);
      return { objects, bytes };
    },

    /**
     * Borra hasta 1000 claves por petición (DeleteObjects) con reintentos y
     * backoff ante 429/5xx: 1 petición por cada 1000 objetos.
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
        const res = await send('POST', '', body, 'application/xml', { delete: '' }, { extraHeaders: { 'content-md5': md5 } });
        if (res.status === 429 || res.status >= 500) {
          await new Promise((r) => setTimeout(r, 400 * Math.pow(2, attempt) + Math.random() * 300));
          continue;
        }
        if (!res.ok) throw new Error('deleteMany ' + res.status + ': ' + (await res.text()).slice(0, 200));
        const xml = await res.text();
        const errors = [...xml.matchAll(/<Error>[\s\S]*?<\/Error>/g)].length;
        return { deleted: keys.length - errors, errors };
      }
      throw new Error('deleteMany: demasiados reintentos (429/5xx)');
    },
  };
}

export function clientFromEnv(overrides = {}) {
  const accessKey = process.env.R2_ACCESS_KEY_ID || '';
  const secretKey = process.env.R2_SECRET_ACCESS_KEY || '';
  if (!accessKey || !secretKey) {
    throw new Error('Faltan R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY (R2 -> Manage R2 API Tokens -> Object Read & Write, solo bucket co-olimpica).');
  }
  return makeClient({
    account: overrides.account || process.env.R2_ACCOUNT_ID || 'a0cda7fea203d85fa222e4bbe2f9f7f4',
    bucket: overrides.bucket || process.env.R2_BUCKET || 'co-olimpica',
    accessKey,
    secretKey,
  });
}

export const sha256HexOf = sha256Hex;



