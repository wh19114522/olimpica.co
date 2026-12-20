/**
 * `/order/<número>` — página de éxito del pedido (contrato §6.2: el connector
 * navega a `/order/<order_number>` y espera 200, nunca 302/301).
 */
import { SECURITY_HEADERS } from '../_shared/headers.js';

export const onRequestGet = async ({ request, env }) => {
  const url = new URL(request.url);
  for (const candidate of ['/order/index.html', '/order/']) {
    const res = await env.ASSETS.fetch(new Request(new URL(candidate, url).toString(), { redirect: 'follow' }));
    if (res.ok) {
      const body = await res.arrayBuffer();
      return new Response(body, { status: 200, headers: SECURITY_HEADERS });
    }
  }
  return new Response('pedido no disponible', { status: 200, headers: SECURITY_HEADERS });
};
