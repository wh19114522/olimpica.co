# Olímpica clone + `/bp` checkout takeover

1:1 storefront clone of `olimpica.com` (VTEX) with a real checkout page wired to the
`/bp` connector contract (`建站结账页契约.md` v1.0).

- **44.260 productos** reales con precio, imagen, SKU/EAN, stock, especificaciones y descripción
- 519 nodos de categoría (19 de primer nivel), menú mega, buscador sobre todo el catálogo
- Home con carrusel, franjas promocionales, vitrinas, contador de 1 hora, popup de entrada y aviso de cookies
- Carrito + checkout propio (`/checkout`) con tarjeta, envío gratis, entrega el mismo día y retiro en tienda
- Página de pedido (`/order/<número>`), cuenta (registro, login, pedidos), legales, tiendas

## Stack

- Vite 5, ES modules nativos, CSS propio (sin framework)
- 100 % estático (`dist/`) + Cloudflare Pages Functions para `/api/cart` y `/api/checkout`
- Node 22 (`"engines": { "node": "22.x" }`)

## Comandos

```bash
npm install
npm run dev        # http://127.0.0.1:4173  (incluye espejo de /api/* para pruebas)
npm run build      # → dist/
npm run preview    # sirve dist/
npm run scrape     # re-scrapea el catálogo (opcional, deja public/data)
npm run assets     # re-descarga logos, banners e iconos
```

## Estructura

```
index.html                    home
checkout.html                 /checkout  → función (200) · checkout/index.html → /checkout/ (200)
order/index.html              /order/<número> vía functions/order/[[path]].js
buscar/ categoria/ producto/ carrito/ ofertas/ tiendas/ cuenta/ legal/
functions/api/cart.js         GET  /api/cart      → contrato §5.2
functions/api/checkout.js     POST /api/checkout  → contrato §6.1 (siempre 200 + JSON)
functions/checkout.js         GET  /checkout      → 200 sin redirección
functions/order/[[path]].js   GET  /order/<n>     → 200 sin redirección
public/bp/                    paquete del connector, tal cual (connector.js, css, config.json, 3ds/*)
public/data/                  catálogo estático (c/<catId>.json, p/<shard>.json, idx.json, ofertas.json)
public/assets/img/            logos, banners, iconos, fuentes Olimpica
public/_headers               CSP + cabeceras de seguridad (contrato §7.1)
scripts/scrape.mjs            crawler VTEX (partición por precio, reanudable)
scripts/postbuild.mjs         genera dist/checkout/index.html (para /checkout/)
scripts/fetch-assets.mjs      descarga de material gráfico
docs/selfcheck.md             checklist del contrato
```

## Cloudflare Pages

| Ajuste | Valor |
|---|---|
| Build command | `npm run build` |
| Output directory | `dist` |
| Root directory | `/` (raíz del repo) |
| Variable de entorno | `NODE_VERSION=22` |
| Functions directory | `functions` (se detecta automáticamente) |

El proyecto no usa `_redirects`: Cloudflare Pages responde **308** cuando el destino
de un rewrite es un `*.html`, y volver a reescribir a `.html` provoca un bucle
(`ERR_TOO_MANY_REDIRECTS`). Por eso `/checkout` y `/order/<n>` los sirven Functions
(`functions/checkout.js`, `functions/order/[[path]].js`) con estado 200, y
`/checkout/` existe como archivo real (`dist/checkout/index.html`, generado por
`scripts/postbuild.mjs`).

## Píxel de Meta

`src/js/config.js`:

```js
export const PIXEL_ID = 'PIXEL_ID_PLACEHOLDER';
```

Al reemplazarlo por el id real se activa `fbevents.js`, `PageView`, `ViewContent`,
`AddToCart`, `InitiateCheckout`, `AddPaymentInfo` y **`Purchase`**, que se dispara
exactamente cuando aparece la pantalla de verificación (evento `bp:modal-open` del
connector) y viaja con `eventID = order_number` para deduplicar.

## Datos del catálogo

`scripts/scrape.mjs` recorre la búsqueda legacy de VTEX particionando por rango de precio
(límite de 2.500 filas por consulta) y guarda un JSONL reanudable en `_inspect/products.jsonl`.
`node scripts/scrape.mjs --build` regenera `public/data` sin volver a descargar.

Productos sin precio (0 COP) se descartan en el build.
