import { defineConfig } from 'vite';
import { onRequestGet as reviewsHandler } from './functions/api/reviews.js';
import { resolve } from 'node:path';

const p = (f) => resolve(process.cwd(), f);

/**
 * Dev-only mirror of the Cloudflare Pages Functions in `functions/api/*`.
 * Keeps `npm run dev` faithful to production for the bp checkout contract
 * (200 + JSON, never a redirect, order_number echoed back).
 */
function apiDevServer() {
  const CORS = {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'access-control-allow-origin': '*',
  };
  const json = (body, status = 200) => ({ statusCode: status, headers: CORS, body: JSON.stringify(body) });
  const readCookie = (req) => {
    const raw = req.headers.cookie || '';
    const hit = /(?:^|;\s*)bp_cart=([^;]+)/.exec(raw);
    if (!hit) return null;
    try {
      const c = JSON.parse(decodeURIComponent(hit[1]));
      return {
        order_number: String(c.order_number || ''),
        currency: 'COP',
        total: Number(c.total) || 0,
        total_amount: String(c.total_amount || ''),
        items: (c.items || []).map((i) => ({ name: String(i.name || ''), qty: Number(i.qty) || 1, price: Number(i.price) || 0 })),
        locale: 'es-CO',
      };
    } catch {
      return null;
    }
  };
  const seen = new Set();
  return {
    name: 'bp-api-dev',
    configureServer(server) {
      /* dev mirrors of public/_redirects */
      server.middlewares.use((req, _res, next) => {
        const url = (req.url || '').split('?')[0];
        if (url === '/checkout' || url === '/checkout/') req.url = '/checkout.html' + (req.url.split('?')[1] ? '?' + req.url.split('?')[1] : '');
        else if (url.startsWith('/order/')) req.url = '/order/index.html' + (req.url.split('?')[1] ? '?' + req.url.split('?')[1] : '');
        next();
      });
      server.middlewares.use('/api/img', async (req, res) => {
        const ALLOWED = new Set(['olimpica.vteximg.com.br', 'olimpica.vtexassets.com', 'qaolimpica.vtexassets.com', 'articulo.mercadolibre.com.co', 'articulo.mercadolibre.com.mx', 'www.colgatepalmolive.com', 'www.hp.com']);
        try {
          const target = new URL(new URL(req.url, 'http://127.0.0.1').searchParams.get('src') || '');
          if (target.protocol !== 'https:' || !ALLOWED.has(target.hostname)) {
            res.writeHead(403, { 'content-type': 'text/plain' });
            return res.end('host no permitido');
          }
          const up = await fetch(target.toString(), { headers: { accept: 'image/*' } });
          if (!up.ok) {
            res.writeHead(up.status === 404 ? 404 : 502, { 'content-type': 'text/plain' });
            return res.end('upstream ' + up.status);
          }
          const buf = Buffer.from(await up.arrayBuffer());
          res.writeHead(200, {
            'content-type': up.headers.get('content-type') || 'image/jpeg',
            'content-length': buf.length,
            'cache-control': 'public, max-age=31536000, immutable',
            'referrer-policy': 'no-referrer',
          });
          res.end(buf);
        } catch {
          res.writeHead(400, { 'content-type': 'text/plain' });
          res.end('src inválida');
        }
      });
      server.middlewares.use('/api/reviews', async (req, res) => {
        try {
          const out = await reviewsHandler({ request: new Request(new URL(req.url, 'http://127.0.0.1')) });
          const body = await out.text();
          res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
          res.end(body);
        } catch {
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ total: 0, average: 0, stars: null }));
        }
      });
      server.middlewares.use('/api/cart', (req, res) => {
        const out = json(
          readCookie(req) || { order_number: '', currency: 'COP', total: 0, total_amount: '$ 0', items: [], locale: 'es-CO' }
        );
        res.writeHead(out.statusCode, out.headers);
        res.end(out.body);
      });
      server.middlewares.use('/api/checkout', (req, res) => {
        if (req.method !== 'POST') {
          const out = json({ ok: false, error_code: 'method_not_allowed', message: 'Usa POST' });
          res.writeHead(out.statusCode, out.headers);
          return res.end(out.body);
        }
        let body = '';
        req.on('data', (c) => (body += c));
        req.on('end', () => {
          let data = {};
          try {
            data = JSON.parse(body || '{}');
          } catch {}
          const order = String(data.order_number || '');
          if (!order) {
            const out = json({ ok: false, error_code: 'missing_order', message: 'No se recibió el número de pedido' });
            res.writeHead(out.statusCode, out.headers);
            return res.end(out.body);
          }
          const out = json({ ok: true, order_number: order, duplicated: seen.has(order) });
          seen.add(order);
          res.writeHead(200, out.headers);
          res.end(out.body);
        });
      });
    },
  };
}

export default defineConfig({
  appType: 'mpa',
  plugins: [apiDevServer()],
  build: {
    target: 'es2022',
    cssTarget: 'chrome90',
    outDir: 'dist',
    assetsInlineLimit: 4096,
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      input: {
        home: p('index.html'),
        buscar: p('buscar/index.html'),
        categoria: p('categoria/index.html'),
        producto: p('producto/index.html'),
        carrito: p('carrito/index.html'),
        ofertas: p('ofertas/index.html'),
        tiendas: p('tiendas/index.html'),
        cuenta: p('cuenta/index.html'),
        ingresar: p('cuenta/ingresar/index.html'),
        registro: p('cuenta/registro/index.html'),
        checkout: p('checkout.html'),
        order: p('order/index.html'),
        notFound: p('404.html'),
        legalTerminos: p('legal/terminos/index.html'),
        legalPrivacidad: p('legal/privacidad/index.html'),
        legalAviso: p('legal/aviso-privacidad/index.html'),
        legalDevoluciones: p('legal/devoluciones/index.html'),
        legalPqr: p('legal/pqr/index.html'),
      },
    },
  },
  server: {
    port: 4173,
    host: '127.0.0.1',
    watch: {
      ignored: ['**/.*.tmpdir/**', '**/.*.tmp', '**/node_modules/**', '**/dist/**', '**/_inspect/**'],
    },
  },
});




