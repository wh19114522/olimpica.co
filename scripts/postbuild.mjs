#!/usr/bin/env node
/**
 * Post-build assets that Cloudflare Pages needs as real files
 * (no `_redirects` rewrites: Pages 308-redirects `*.html` targets, which would
 * bounce back into the rewrite and loop).
 *
 *   dist/checkout/index.html  →  /checkout/  (200)
 *   dist/checkout.html        →  /checkout   (200, clean URL)
 *   dist/order/index.html     →  served by functions/order/[[path]].js for /order/<n>
 */
import fs from 'node:fs';
import path from 'node:path';

const DIST = 'dist';

function copyDirIndex(src, destDir) {
  if (!fs.existsSync(src)) {
    console.error('missing', src);
    process.exitCode = 1;
    return;
  }
  fs.mkdirSync(destDir, { recursive: true });
  fs.copyFileSync(src, path.join(destDir, 'index.html'));
  console.log('postbuild →', path.join(destDir, 'index.html'));
}

copyDirIndex(path.join(DIST, 'checkout.html'), path.join(DIST, 'checkout'));

/* sanity: the contract DOM must survive the copy */
const html = fs.readFileSync(path.join(DIST, 'checkout', 'index.html'), 'utf8');
for (const id of ['bp-form', 'bp-card-number', 'bp-card-expiry', 'bp-card-cvc', 'bp-total', 'bp-error', 'bp-submit']) {
  if (!html.includes(`id="${id}"`)) {
    console.error('checkout page lost #' + id);
    process.exitCode = 1;
  }
}
