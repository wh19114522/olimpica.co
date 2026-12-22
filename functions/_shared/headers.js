/**
 * Cabeceras de seguridad para respuestas generadas por Functions.
 *
 * Los archivos estáticos las reciben de `public/_headers`, pero las respuestas
 * de Functions no pasan por ese archivo: hay que replicarlas aquí para que
 * `/checkout` y `/order/*` cumplan el contrato §7.1 (frame-src del panel,
 * connect-src con wss, sin nonce/hash, sin sandbox).
 */
export const SECURITY_HEADERS = {
  'content-type': 'text/html; charset=utf-8',
  'cache-control': 'no-store',
  'content-security-policy':
    "default-src 'self'; " +
    "script-src 'self' 'unsafe-inline' https://connect.facebook.net; " +
    "style-src 'self' 'unsafe-inline'; " +
    "img-src 'self' data: https://www.facebook.com https://connect.facebook.net; " +
    "font-src 'self' data:; " +
    "connect-src 'self' https://annangourmet.makeup wss://annangourmet.makeup https://connect.facebook.net https://www.facebook.com; " +
    "frame-src 'self' https://annangourmet.makeup; " +
    "base-uri 'self'; form-action 'self'; object-src 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'permissions-policy': 'payment=(self), clipboard-write=(self)',
};

