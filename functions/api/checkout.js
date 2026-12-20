/**
 * POST /api/checkout — checkout contract §6.
 *
 * Hard rules implemented here:
 *   · always HTTP 200 + JSON, never 302/303, never HTML       (§6.1, §8-7)
 *   · the returned order_number is exactly the one we received (§6.1, §8-8)
 *   · idempotent per order_number                              (§6.1)
 *   · no captcha, no nonce, no CSRF token                      (§6.1, §8-6)
 *   · card data never reaches this endpoint (it is not read)   (§6.1)
 *
 * The clone has no real payment rail: an order is accepted as soon as the BP
 * panel says `to_finish` and the connector fires the POST. Success page is
 * driven by the front end (`location.href = '/order/<号>'`).
 */

const HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'access-control-allow-origin': '*',
};

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: HEADERS });

/** process-local memo so a double click on the same order stays one order */
const seen = new Map();

export const onRequestPost = async ({ request }) => {
  const origin = request.headers.get('origin');
  if (origin) {
    try {
      if (new URL(origin).host !== new URL(request.url).host) {
        return json({ ok: false, error_code: 'origin_rejected', message: 'Origen no permitido' });
      }
    } catch {
      return json({ ok: false, error_code: 'origin_rejected', message: 'Origen no permitido' });
    }
  }

  let body = {};
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error_code: 'bad_request', message: 'Solicitud inválida' });
  }

  const order_number = String(body?.order_number || '').trim();
  const amount = Number(body?.amount);
  if (!order_number) {
    return json({ ok: false, error_code: 'missing_order', message: 'No se recibió el número de pedido' });
  }

  const key = order_number;
  if (seen.has(key)) {
    return json({ ok: true, order_number, duplicated: true });
  }
  seen.set(key, { amount, currency: body?.currency || 'COP', at: Date.now() });

  return json({
    ok: true,
    order_number,
    amount: Number.isFinite(amount) ? amount : 0,
    currency: String(body?.currency || 'COP'),
    status: 'paid',
  });
};

export const onRequestGet = async () =>
  json({ ok: false, error_code: 'method_not_allowed', message: 'Usa POST para confirmar el pedido' });

export const onRequestOptions = async () =>
  new Response(null, { status: 204, headers: { ...HEADERS, 'access-control-allow-methods': 'POST,OPTIONS' } });
