/**
 * GET /api/img?src=<url codificada>
 *
 * Capa de medios del sitio. El navegador del visitante solo habla con este
 * dominio: nunca con el CDN de la tienda original (sin hotlink, sin Referer).
 *
 * Orden de resolución:
 *   1. caché del edge (Cache API)
 *   2. bucket R2 (binding MEDIA)
 *   3. CDN de origen  → solo la primera vez; se guarda en R2
 *
 * IMPORTANTE (deduplicación): el CDN original ignora `width/height/aspect`
 * —devuelve exactamente los mismos bytes—, así que la clave de R2 se calcula
 * sobre la URL **canónica** (sin esos parámetros). Resultado: una sola copia
 * por imagen en vez de una por cada tamaño que pida el CSS.
 * El navegador escala igual que antes: los píxeles servidos son idénticos.
 */

const ALLOWED = new Set([
  'olimpica.vteximg.com.br',
  'olimpica.vtexassets.com',
  'qaolimpica.vtexassets.com',
  'articulo.mercadolibre.com.co',
  'articulo.mercadolibre.com.mx',
  'www.colgatepalmolive.com',
  'www.hp.com',
]);

/** parámetros que no cambian los bytes: no entran en la clave de R2 */
const VOLATILE_PARAMS = ['width', 'height', 'aspect'];

const IMMUTABLE = {
  'cache-control': 'public, max-age=31536000, stale-while-revalidate=86400',
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff',
  'timing-allow-origin': '*',
};

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif', 'image/svg+xml': 'svg' };

const fail = (status, message) =>
  new Response(message, {
    status,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' },
  });

export function canonicalUrl(src) {
  const u = new URL(src);
  for (const p of VOLATILE_PARAMS) u.searchParams.delete(p);
  return u.toString();
}

async function keyFor(canonical) {
  const data = new TextEncoder().encode(canonical);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const onRequestGet = async (context) => {
  const { request, env, waitUntil } = context;

  let raw;
  try {
    raw = new URL(new URL(request.url).searchParams.get('src') || '');
  } catch {
    return fail(400, 'src inválida');
  }
  if (raw.protocol !== 'https:' || !ALLOWED.has(raw.hostname)) return fail(403, 'host no permitido');

  const canonical = canonicalUrl(raw.toString());

  const edge = caches.default;
  const edgeKey = new Request(new URL(request.url).toString(), { method: 'GET' });
  const edgeHit = await edge.match(edgeKey);
  if (edgeHit) return edgeHit;

  const hash = await keyFor(canonical);
  const bucket = env && env.MEDIA;

  if (bucket) {
    for (const ext of Object.values(EXT)) {
      const obj = await bucket.get(`media/${hash}.${ext}`);
      if (!obj) continue;
      const cached = new Response(obj.body, {
        status: 200,
        headers: {
          ...IMMUTABLE,
          'content-type': (obj.httpMetadata && obj.httpMetadata.contentType) || `image/${ext}`,
          'x-media-source': 'r2',
          etag: obj.httpEtag,
        },
      });
      await edge.put(edgeKey, cached.clone());
      return cached;
    }
  }

  let upstream;
  try {
    upstream = await fetch(canonical, {
      headers: { accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8' },
      // el runtime de Workers no añade Referer a las subpeticiones
    });
  } catch {
    return fail(502, 'upstream inalcanzable');
  }
  if (!upstream.ok) return fail(upstream.status === 404 ? 404 : 502, 'upstream ' + upstream.status);

  const type = upstream.headers.get('content-type') || 'image/jpeg';
  const bytes = await upstream.arrayBuffer();

  if (bucket) {
    const ext = EXT[type.split(';')[0].trim()] || 'jpg';
    waitUntil(
      bucket
        .put(`media/${hash}.${ext}`, bytes, { httpMetadata: { contentType: type, cacheControl: IMMUTABLE['cache-control'] } })
        .catch(() => {})
    );
  }

  const res = new Response(bytes, {
    status: 200,
    headers: { ...IMMUTABLE, 'content-type': type, 'x-media-source': bucket ? 'upstream+saved' : 'upstream' },
  });
  await edge.put(edgeKey, res.clone());
  return res;
};
