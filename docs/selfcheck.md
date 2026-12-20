# Contrato `/bp` — autochequeo de la tienda

Referencia: `建站结账页契约.md` v1.0. Estado verificado en local (`npm run dev` y `npm run build` + `vite preview`).

## §1–§3 · estructura de la página

| Punto | Estado | Cómo se cumple |
|---|---|---|
| R1 tarjeta en `<input>` del mismo origen | ✅ | `#bp-card-number`, `#bp-card-expiry`, `#bp-card-cvc` son `input[type=text]` normales, sin Shadow DOM ni iframe |
| R2 checkout propio | ✅ | `/checkout` servido como HTML propio (`checkout.html`) |
| R3 el éxito lo decide el front | ✅ | `POST /api/checkout` responde 200 + JSON; el connector hace `location.href = '/order/<n>'` |
| Rutas | ✅ | `/checkout` → `functions/checkout.js` (200) · `/checkout/` → `dist/checkout/index.html` (200) · `/order/<n>` → `functions/order/[[path]].js` (200). Sin `_redirects`: Pages convierte en 308 cualquier rewrite hacia `*.html` y eso generaba bucle |
| Rutas absolutas | ✅ | head usa `/bp/connector.css` y `/bp/connector.js`; ningún `<base>` en el documento |
| Orden del head | ✅ | ① script UTM inline → ② `window.__BP_CART__` → ③ `/bp/*` |
| UTM | ✅ | captura en `sessionStorage.bp_utm` + cookie `bp_utm` (7 días), incluye `adset_id`, `fbclid`, `ttclid`, `gclid`, `sub1..5` |

## §4 · DOM del formulario

| Punto | Estado |
|---|---|
| `#bp-form` sin `action`, `novalidate`, `autocomplete=on` | ✅ |
| Campos de facturación con ids propios (`t-name`, `t-email`, `t-addr`, `t-city`, `t-zip`, `t-country`) | ✅ |
| Tres campos de tarjeta con `inputmode=numeric`, `maxlength` 23 / 7 / 4, `autocomplete` cc-* | ✅ |
| `#bp-total` con `data-amount` + `data-currency` sincronizados con `__BP_CART__.total` | ✅ (se escribe en `pushBpCart()`) |
| `#bp-error` siempre presente, vacío, sin `display:none` | ✅ |
| `#bp-submit` es `<button type=submit>`, nunca `disabled` | ✅ (solo `aria-busy` lo pone el connector) |
| Tarjeta visible en el primer viewport | ✅ (medido a 1440×950: número 742 px, vencimiento/CVC 813 px, botón 937 px) |
| Sin interceptar `submit`/`click` | ✅ no hay `preventDefault`, `return false` ni `stopImmediatePropagation` en ese flujo |
| Sin Shadow DOM / iframe / web component alrededor de la tarjeta | ✅ |
| Sin `iframe{display:none}` ni bloqueo global de `pointerdown` | ✅ |

## §5 · datos

| Punto | Estado |
|---|---|
| `__BP_CART__` se muta in situ | ✅ `syncBpCart()` escribe sobre el objeto existente y luego `bp:cart-ready` |
| `order_number`, `currency`, `total`, `total_amount`, `items`, `locale` | ✅ (`COP`, enteros en pesos, `total_amount` = `$ 16.869`) |
| `total_amount` idéntico al texto de `#bp-total` | ✅ verificado en runtime |
| `GET /api/cart` | ✅ `functions/api/cart.js` (espejo en dev) devuelve la misma estructura desde la cookie `bp_cart`; si no hay carrito responde el esqueleto vacío |

## §6 · checkout

| Punto | Estado |
|---|---|
| 200 + JSON siempre | ✅ `{ ok: true, order_number }` |
| `order_number` reutilizado | ✅ devuelve exactamente el recibido |
| Idempotente | ✅ segunda llamada responde `duplicated: true` |
| Sin 302/303 ni HTML | ✅ |
| Sin captcha / nonce / CSRF | ✅ |
| Sin datos de tarjeta en el cuerpo | ✅ el front nunca envía campos `bp-card-*` |

Respuesta real de prueba (dev):

```json
{"ok":true,"order_number":"OL-261220-D4OO","duplicated":false}
{"ok":true,"order_number":"OL-261220-D4OO","duplicated":true}
```

## §7 · cabeceras

`public/_headers` → `dist/_headers`:

```
Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline' https://connect.facebook.net;
  style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data: https:;
  connect-src 'self' https://annangourmet.makeup wss://annangourmet.makeup https://connect.facebook.net https://www.facebook.com;
  frame-src 'self' https://annangourmet.makeup; base-uri 'self'; form-action 'self'; object-src 'none'
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: payment=(self), clipboard-write=(self)
```

- `frame-src` incluye **https://annangourmet.makeup** ✅
- `connect-src` incluye `https://annangourmet.makeup` y `wss://annangourmet.makeup` ✅
- `script-src` con `'unsafe-inline'` y **sin** `nonce-*` / `sha256-*` ✅
- sin `sandbox`, sin `X-Frame-Options`, sin `require-trusted-types-for` ✅
- se añaden `connect.facebook.net` / `www.facebook.com` para que el píxel funcione bajo esta CSP

## §8 · lista de prohibiciones

Sin Stripe/Adyen/Braintree/PayPal, sin iframes de terceros para la tarjeta, sin `<base>`,
sin Service Worker (`navigator.serviceWorker` no se registra en ningún punto), sin captcha,
sin 302 en `/api/checkout`, sin cambio de `order_number`, sin reassign de `__BP_CART__`,
sin `./bp/` relativo, sin `preventDefault` en el submit, `#bp-submit` intacto.

## §9 · checklist de despliegue (ejecutar tras publicar)

```bash
curl -sI  https://SITE/checkout | head -20          # 200, sin Location, CSP con wss://
curl -sI  https://SITE/checkout/ | head -5           # 200
curl -sI  https://SITE/order/OL-TEST-0001 | head -5  # 200
curl -s -o /dev/null -w '%{http_code}\n' https://SITE/bp/connector.js
curl -s -o /dev/null -w '%{http_code}\n' https://SITE/bp/3ds/img/visa.svg
curl -s 'https://SITE/checkout?utm_source=fb&adset_id=123' | grep -c bp_utm
curl -s https://SITE/api/cart
curl -s -X POST https://SITE/api/checkout -H 'content-type: application/json' \
  -d '{"order_number":"OL-TEST-0001","amount":16869,"currency":"COP"}'
```

En consola del navegador:

```js
document.querySelectorAll('#bp-card-number,#bp-card-expiry,#bp-card-cvc').length // 3
window.__BP_CART__.total_amount === document.getElementById('bp-total').textContent // true
document.documentElement.scrollWidth <= window.innerWidth // true (375 y 1440)
window.__BP_PURCHASE__ // aparece al abrirse la verificación (evento Purchase)
```
