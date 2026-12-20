#!/usr/bin/env node
/**
 * Olímpica catalog crawler → raw JSONL cache + dist-ready data files.
 *
 *   node scripts/scrape.mjs            # crawl (resumable) + build data
 *   node scripts/scrape.mjs --build    # only rebuild data files from cache
 *   LIMIT_PRICE=5000 node ... --nobuild   # smoke test on a price window
 *
 * VTEX legacy search caps paging at 2500 rows per query and its category
 * filters are not indexed for this sales channel, so the whole catalog is
 * partitioned by *price* (P:[lo TO hi]) — the one facet that does resolve —
 * bisecting until every slice fits under the window.
 */
import fs from 'node:fs';
import path from 'node:path';

const BASE = 'https://www.olimpica.com';
const SEARCH = `${BASE}/api/catalog_system/pub/products/search`;
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const CACHE_DIR = '_inspect';
const JSONL = process.env.CACHE || path.join(CACHE_DIR, 'products.jsonl');
const OUT = 'public/data';
const CONC = 4;
const PAGE = 50;
const WINDOW = 2500;
const MAX_PRICE = 20_000_000;

const args = new Set(process.argv.slice(2));
fs.mkdirSync(CACHE_DIR, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

let requests = 0;
async function jget(url, tries = 6) {
  for (let i = 0; i < tries; i++) {
    requests++;
    try {
      const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/json' } });
      if (r.status === 200 || r.status === 206) return await r.json();
      if (r.status === 400 || r.status === 404) return [];
      await sleep(400 * (i + 1));
    } catch {
      await sleep(600 * (i + 1));
    }
  }
  return null;
}

const stripTags = (h) =>
  String(h || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

const priceOf = (p) => p?.items?.[0]?.sellers?.[0]?.commertialOffer?.Price ?? 0;

function project(p) {
  const item = p?.items?.[0];
  const offer = item?.sellers?.[0]?.commertialOffer;
  if (!item || !offer) return null;
  const imgs = [...new Set((item.images || []).map((i) => i.imageUrl).filter(Boolean))].slice(0, 5);
  if (!imgs.length) return null;

  const skip = new Set(['ean', 'measurement_unit', 'unit_multiplier', 'unit_multiplier_un', 'parametros']);
  const sp = [];
  for (const key of p.allSpecifications || []) {
    if (skip.has(key)) continue;
    const raw = Array.isArray(p[key]) ? p[key][0] : p[key];
    const v = stripTags(raw).slice(0, 110);
    if (!v) continue;
    if (sp.length >= 14) break;
    sp.push([key, v]);
  }

  return {
    i: String(p.productId),
    n: String(p.productName || '').trim(),
    b: String(p.brand || '').trim(),
    c: String(p.categoryId || ''),
    cp: String(p.categories?.[0] || ''),
    cl: (p.categories || []).map(String),
    s: String(p.linkText || '').trim(),
    sku: String(item.itemId || ''),
    ean: String(item.ean || ''),
    u: String(item.measurementUnit || 'un'),
    mu: Number(item.unitMultiplier) || 1,
    p: Math.round(offer.Price || 0),
    l: Math.round(offer.ListPrice || offer.Price || 0),
    pd: Math.round(offer.PriceWithoutDiscount || offer.Price || 0),
    q: Number(offer.AvailableQuantity) || 0,
    im: imgs,
    d: stripTags(p.description || '').slice(0, 900),
    sp,
  };
}

/* ------------------------------------------------------------------ crawl */

async function overflowing(fqs) {
  const rows = await jget(`${SEARCH}?${[...fqs, `_from=${WINDOW - 50}`, `_to=${WINDOW - 1}`].join('&')}`);
  return !!rows && rows.length === PAGE;
}

async function priceBounds(fqs) {
  const asc = await jget(`${SEARCH}?${[...fqs, '_from=0', '_to=0', 'O=OrderByPriceASC'].join('&')}`);
  const desc = await jget(`${SEARCH}?${[...fqs, '_from=0', '_to=0', 'O=OrderByPriceDESC'].join('&')}`);
  const lo = asc?.[0] ? Math.max(0, Math.floor(priceOf(asc[0]))) : 0;
  const hi = desc?.[0] ? Math.min(MAX_PRICE, Math.ceil(priceOf(desc[0]))) : MAX_PRICE;
  return [lo, hi];
}

function makeWriter() {
  const fh = fs.createWriteStream(JSONL, { flags: 'a' });
  let seen = 0;
  return {
    put(rec) {
      fh.write(JSON.stringify(rec) + '\n');
      seen++;
    },
    count: () => seen,
    close: () => new Promise((r) => fh.end(r)),
  };
}

const warnings = [];

/**
 * Count-balanced partition: ask for the price of the 2401st cheapest row; every
 * slice below the pivot is guaranteed to fit the 2500 window, so recursion is
 * shallow (one extra level per 2450 products) instead of a deep value bisection.
 */
async function collectPrice(fqs, lo, hi, emit, depth = 0, brandPass = false) {
  if (lo > hi) return;
  const slice = [...fqs, `fq=P:[${lo} TO ${hi}]`];

  if (!(await overflowing(slice)) || depth > 40) {
    const offsets = [];
    for (let f = 0; f < WINDOW; f += PAGE) offsets.push(f);
    let rowsOut = 0;
    for (let i = 0; i < offsets.length; i += 5) {
      const batch = offsets.slice(i, i + 5);
      const res = await Promise.all(
        batch.map((f) => jget(`${SEARCH}?${[...slice, `_from=${f}`, `_to=${f + PAGE - 1}`].join('&')}`))
      );
      let stop = false;
      for (const rows of res) {
        if (!rows || !rows.length) {
          stop = true;
          break;
        }
        rowsOut += rows.length;
        emit(rows);
        if (rows.length < PAGE) stop = true;
      }
      if (stop) break;
    }
    return rowsOut;
  }

  const pivotRows = await jget(
    `${SEARCH}?${[...slice, `_from=${WINDOW - 100}`, `_to=${WINDOW - 100}`, 'O=OrderByPriceASC'].join('&')}`
  );
  const pivot = pivotRows?.[0] ? Math.floor(priceOf(pivotRows[0])) : null;

  if (pivot == null || pivot >= hi) {
    if (lo < hi) {
      // dense price band: fall back to a numeric split around the midpoint
      const mid = Math.floor((lo + hi) / 2);
      if (mid < hi) {
        await collectPrice(fqs, lo, mid, emit, depth + 1, brandPass);
        await collectPrice(fqs, mid + 1, hi, emit, depth + 1, brandPass);
        return;
      }
    }
    if (brandPass) {
      warnings.push({ price: [lo, hi], note: 'single price cluster, took first window' });
      const offsets = [];
      for (let f = 0; f < WINDOW; f += PAGE) offsets.push(f);
      for (let i = 0; i < offsets.length; i += 5) {
        const batch = offsets.slice(i, i + 5);
        const res = await Promise.all(
          batch.map((f) => jget(`${SEARCH}?${[...slice, `_from=${f}`, `_to=${f + PAGE - 1}`].join('&')}`))
        );
        let stop = false;
        for (const rows of res) {
          if (!rows || !rows.length) {
            stop = true;
            break;
          }
          emit(rows);
          if (rows.length < PAGE) stop = true;
        }
        if (stop) break;
      }
      return;
    }
    // thousands of rows share one exact price: break the tie by brand once
    const brands = new Set();
    for (const f of [0, 50, 100, 150, 200]) {
      const head = await jget(`${SEARCH}?${[...slice, `_from=${f}`, `_to=${f + 49}`].join('&')}`);
      for (const p of head || []) if (p.brandId) brands.add(p.brandId);
    }
    if (brands.size) {
      for (const bid of brands) {
        await collectPrice([...fqs, `fq=B:${bid}`], lo, hi, emit, depth + 1, true);
      }
      warnings.push({ price: [lo, hi], brands: brands.size });
    } else {
      warnings.push({ price: [lo, hi], dropped: 'unbrandable' });
    }
    return;
  }

  await collectPrice(fqs, lo, pivot, emit, depth + 1, brandPass);
  await collectPrice(fqs, pivot + 1, hi, emit, depth + 1, brandPass);
}

function flattenTree(nodes, trail = []) {
  return nodes.map((n) => ({
    id: String(n.id),
    name: n.name,
    slug: String(n.url || '').replace(BASE + '/', ''),
    trail: [...trail, n.name],
    children: flattenTree(n.children || [], [...trail, n.name]),
  }));
}

async function crawl() {
  const tree = await jget(`${BASE}/api/catalog_system/pub/category/tree/4`);
  const nodes = flattenTree(tree || []);
  log(`tree: ${nodes.length} top categories`);

  const done = new Set();
  if (fs.existsSync(JSONL)) {
    for (const line of fs.readFileSync(JSONL, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      try {
        done.add(JSON.parse(line).i);
      } catch {}
    }
  }
  log(`cache: ${done.size} products already stored`);

  const writer = makeWriter();
  let saved = 0;
  const store = (rows) => {
    for (const p of rows) {
      const rec = project(p);
      if (!rec || done.has(rec.i)) continue;
      done.add(rec.i);
      writer.put(rec);
      saved++;
    }
  };

  if (process.env.LIMIT_PRICE) {
    const out = [];
    await collectPrice([], 0, Number(process.env.LIMIT_PRICE), (rows) => out.push(...rows));
    store(out);
    log(`smoke: price 0..${process.env.LIMIT_PRICE} → ${out.length} rows, ${saved} new, ${requests} requests`);
  } else {
    const [lo, hi] = await priceBounds([]);
    log(`price universe: ${lo} .. ${hi}`);
    await collectPrice([], lo, hi, (rows) => {
      store(rows);
      if (saved % 2500 < rows.length) log(`… ${done.size} products stored, ${requests} requests`);
    });
    log(`crawl pass done: total=${done.size} req=${requests}`);
  }

  await writer.close();
  if (warnings.length) log('WARN concentrated prices:', JSON.stringify(warnings).slice(0, 800));
  fs.writeFileSync(path.join(CACHE_DIR, 'warnings.json'), JSON.stringify(warnings, null, 1));
  log(`crawl done: ${done.size} products, ${requests} requests`);
}

/* ------------------------------------------------------------------ build */

function build(nodes) {
  const recs = new Map();
  const lines = fs.existsSync(JSONL) ? fs.readFileSync(JSONL, 'utf8').split('\n') : [];
  for (const line of lines) {
    if (!line.trim()) continue;
    let r;
    try {
      r = JSON.parse(line);
    } catch {
      continue;
    }
    const prev = recs.get(r.i);
    if (!prev || (r.im.length > prev.im.length && r.p > 0)) recs.set(r.i, r);
  }
  const all = [...recs.values()].filter((r) => r.p > 0);
  log(`build: ${all.length} unique products with price`);

  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(path.join(OUT, 'c'), { recursive: true });
  fs.mkdirSync(path.join(OUT, 'p'), { recursive: true });

  const nodeById = new Map();
  const walk = (n) => {
    nodeById.set(n.id, n);
    n.children.forEach(walk);
  };
  nodes.forEach(walk);

  // products whose categoryId is missing from the tree fall back to their path's deepest node
  const byPath = new Map();
  for (const [id, n] of nodeById) byPath.set('/' + n.trail.join('/') + '/', n);

  const bucket = new Map();
  let orphan = 0;
  for (const r of all) {
    let node = nodeById.get(r.c);
    if (!node && r.cp) node = byPath.get(r.cp);
    if (!node) {
      orphan++;
      continue;
    }
    r.nodeId = node.id;
    if (!bucket.has(node.id)) bucket.set(node.id, []);
    bucket.get(node.id).push(r);
  }
  log(`categories resolved: orphan=${orphan}`);

  const rollup = (node) => {
    node.own = (bucket.get(node.id) || []).length;
    node.count = node.own + node.children.reduce((a, c) => a + rollup(c), 0);
    return node.count;
  };
  nodes.forEach(rollup);

  const card = (r) => ({ i: r.i, n: r.n, b: r.b, p: r.p, l: r.l, q: r.q, im: r.im[0], c: r.nodeId });
  const CAP = 2400;

  const collect = (node, rows, seenIds) => {
    const own = bucket.get(node.id) || [];
    for (const r of own) {
      if (seenIds.has(r.i)) continue;
      seenIds.add(r.i);
      rows.push(r);
      if (rows.length >= CAP) return true;
    }
    for (const ch of node.children) if (collect(ch, rows, seenIds)) return true;
    return false;
  };

  const writeCat = (node) => {
    if (node.count > 0) {
      const rows = [];
      collect(node, rows, new Set());
      fs.writeFileSync(
        path.join(OUT, 'c', `${node.id}.json`),
        JSON.stringify({
          id: node.id,
          name: node.name,
          trail: node.trail,
          slug: node.slug,
          total: node.count,
          truncated: node.count > rows.length,
          children: node.children.map((c) => ({ id: c.id, n: c.name, s: c.slug, c: c.count })),
          items: rows.map(card),
        })
      );
    }
    node.children.forEach(writeCat);
  };
  nodes.forEach(writeCat);

  const slimTree = (node) => ({ id: node.id, n: node.name, s: node.slug, c: node.count, ch: node.children.map(slimTree) });
  fs.writeFileSync(path.join(OUT, 'cats.json'), JSON.stringify(nodes.map(slimTree)));

  const SHARDS = 197;
  const shards = Array.from({ length: SHARDS }, () => ({}));
  for (const r of all) {
    const slim = { ...r, im: r.im.slice(0, 3) };
    delete slim.cl;
    shards[Number(r.i.slice(-4)) % SHARDS][r.i] = slim;
  }
  shards.forEach((s, i) => fs.writeFileSync(path.join(OUT, 'p', `${i}.json`), JSON.stringify(s)));

  const IMG_BASE = 'https://olimpica.vtexassets.com/arquivos/ids/';
  const imgKey = (url) => (String(url).startsWith(IMG_BASE) ? String(url).slice(IMG_BASE.length) : String(url));
  const idx = all
    .map((r) => [Number(r.i), r.n, r.b, Number(r.nodeId), r.p, r.l, imgKey(r.im[0])])
    .sort((a, b) => a[0] - b[0]);
  fs.writeFileSync(path.join(OUT, 'idx.json'), JSON.stringify(idx));

  const discounted = all.filter((r) => r.p > 0 && r.l > r.p).sort((a, b) => (b.l - b.p) / b.l - (a.l - a.p) / a.l);
  fs.writeFileSync(path.join(OUT, 'ofertas.json'), JSON.stringify(discounted.slice(0, 2400).map(card)));

  const seed = (r) => (Number(r.i) * 2654435761) % 1000003;
  const popular = all.filter((r) => r.p > 0).sort((a, b) => seed(a) - seed(b));
  const bigTicket = all.filter((r) => r.p > 150_000 && r.p < 8_000_000);
  const flash = all.filter((r) => r.q > 0 && r.q < 30 && r.p > 20_000).slice(0, 60);

  const bannersFile = path.join(CACHE_DIR, 'banners.json');
  const home = {
    banners: fs.existsSync(bannersFile) ? JSON.parse(fs.readFileSync(bannersFile, 'utf8')) : [],
    ofertas: discounted.slice(0, 40).map(card),
    populares: popular.slice(0, 40).map(card),
    electro: bigTicket.slice(0, 40).map(card),
    flash: flash.slice(0, 20).map(card),
    cats: nodes.map((n) => ({ id: n.id, n: n.name, s: n.slug, c: n.count })),
    stats: { products: all.length, categories: nodes.length },
  };
  fs.writeFileSync(path.join(OUT, 'home.json'), JSON.stringify(home));

  const totalSize = fs
    .readdirSync(OUT, { recursive: true })
    .map((f) => path.join(OUT, String(f)))
    .filter((f) => fs.statSync(f).isFile())
    .reduce((a, f) => a + fs.statSync(f).size, 0);
  log(
    `build done: ${all.length} products · ${fs.readdirSync(path.join(OUT, 'c')).length} category files · ${(totalSize / 1048576).toFixed(1)} MB`
  );
  return all.length;
}

async function main() {
  const tree = await jget(`${BASE}/api/catalog_system/pub/category/tree/4`);
  const nodes = flattenTree(tree || []);
  if (!args.has('--build')) await crawl();
  if (args.has('--nobuild')) return;
  const n = build(nodes);
  if (!n) throw new Error('no products built');
  fs.writeFileSync(
    path.join(CACHE_DIR, 'scrape-report.json'),
    JSON.stringify({ products: n, requests, warnings: warnings.length, at: new Date().toISOString() }, null, 1)
  );
}

main().catch((e) => {
  console.error('FATAL', e);
  process.exit(1);
});



