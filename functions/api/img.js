/**
 * GET /api/img?src=<url codificada>
 *
 * Capa de medios del sitio. El navegador del visitante solo habla con este
 * dominio: nunca con el CDN de la tienda original (sin hotlink, sin Referer,
 * sin exponer nuestro dominio en logs ajenos).
 *
 * Orden de resolución:
 *   1. caché del edge (Cache API)      → instantáneo
 *   2. bucket R2 (binding MEDIA)       → si ya se descargó alguna vez
 *   3. CDN de origen                   → solo la primera vez; se guarda en R2
 *
 * Si el proyecto no tiene el binding MEDIA configurado, sigue funcionando
 * igual que antes (edge + origen), así que el sitio no depende de R2 para
 * arrancar. La clave es el SHA-256 de la URL completa (incluye parámetros de
 * tamaño), de modo que cada variante servida queda idéntica píxel a píxel.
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

/** sha256 hex (WebCrypto disponible en Workers y en Node 22) */
async function keyFor(src) {
  const data = new TextEncoder().encode(src);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const onRequestGet = async (context) => {
  const { request, env, waitUntil } = context;

  let target;
  try {
    target = new URL(new URL(request.url).searchParams.get('src') || '');
  } catch {
    return fail(400, 'src inválida');
  }
  if (target.protocol !== 'https:' || !ALLOWED.has(target.hostname)) return fail(403, 'host no permitido');

  const edge = caches.default;
  const edgeKey = new Request(new URL(request.url).toString(), { method: 'GET' });
  const edgeHit = await edge.match(edgeKey);
  if (edgeHit) return edgeHit;

  const hash = await keyFor(target.toString());
  const bucket = env && env.MEDIA;

  /* 2) R2: ya descargado antes */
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

  /* 3) origen: primera descarga, se guarda en R2 para la próxima */
  let upstream;
  try {
    upstream = await fetch(target.toString(), {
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
