/**
 * `/order/<número>` — página de éxito del pedido.
 *
 * El connector navega a `/order/<order_number>`; no existen archivos por pedido,
 * así que se sirve el HTML de `/order/` con estado 200 (sin 302/301 y sin pasar
 * por la redirección de URLs limpias de Pages).
 */
export const onRequestGet = async ({ request, env }) => {
  const url = new URL(request.url);
  for (const candidate of ['/order/index.html', '/order/']) {
    const res = await env.ASSETS.fetch(new Request(new URL(candidate, url).toString(), { redirect: 'follow' }));
    if (res.ok) {
      const body = await res.arrayBuffer();
      return new Response(body, {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
      });
    }
  }
  return new Response('pedido no disponible', {
    status: 200,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
  });
};
