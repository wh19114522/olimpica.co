/**
 * GET /api/img?src=<url codificada>
 *
 * Proxy de imágenes: el navegador del visitante solo habla con este sitio,
 * nunca con el CDN de la tienda original. El fetch sale del Worker (sin
 * Referer y sin cookies del visitante) y la respuesta se guarda 30 días en la
 * caché del edge, así que el CDN externo no recibe el dominio propio.
 *
 * Solo se permiten los hostnames de imagen que aparecen en los datos.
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

const fail = (status, message) =>
  new Response(message, {
    status,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' },
  });

export const onRequestGet = async ({ request }) => {
  let target;
  try {
    target = new URL(new URL(request.url).searchParams.get('src') || '');
  } catch {
    return fail(400, 'src inválida');
  }
  if (target.protocol !== 'https:' || !ALLOWED.has(target.hostname)) return fail(403, 'host no permitido');

  const cache = caches.default;
  const key = new Request(new URL(request.url).toString(), { method: 'GET' });
  const hit = await cache.match(key);
  if (hit) return hit;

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

  const res = new Response(upstream.body, {
    status: 200,
    headers: { ...IMMUTABLE, 'content-type': upstream.headers.get('content-type') || 'image/jpeg' },
  });

  await cache.put(key, res.clone());
  return res;
};
