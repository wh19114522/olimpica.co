/**
 * `/checkout` — el contrato exige 200 sin redirección.
 *
 * Cloudflare Pages redirige (308) las peticiones a `*.html` hacia la URL limpia,
 * así que no se puede resolver con `_redirects`/rewrite: se sirve el asset
 * directamente desde Functions, que tiene prioridad sobre el estático.
 */
export const onRequestGet = async ({ request, env }) => {
  const url = new URL(request.url);
  for (const candidate of ['/checkout/index.html', '/checkout/', '/checkout.html']) {
    const res = await env.ASSETS.fetch(new Request(new URL(candidate, url).toString(), { redirect: 'follow' }));
    if (res.ok) {
      const body = await res.arrayBuffer();
      return new Response(body, {
        status: 200,
        headers: {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'no-store',
        },
      });
    }
  }
  return new Response('checkout no disponible', {
    status: 200,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
  });
};
