/* Static catalog access — every dataset is a plain JSON file served from /data. */

const SHARDS = 197;
const mem = new Map();

export const IMG_BASE = 'https://olimpica.vtexassets.com/arquivos/ids/';

function fetchJson(url) {
  if (!mem.has(url)) {
    mem.set(
      url,
      fetch(url, { credentials: 'omit' })
        .then((r) => {
          if (!r.ok) throw new Error(url + ' → ' + r.status);
          return r.json();
        })
        .catch((e) => {
          mem.delete(url);
          throw e;
        })
    );
  }
  return mem.get(url);
}

export const loadCats = () => fetchJson('/data/cats.json');
export const loadHome = () => fetchJson('/data/home.json');
export const loadOfertas = () => fetchJson('/data/ofertas.json');
export const loadCat = (id) => fetchJson('/data/c/' + id + '.json');
export const loadIndex = () => fetchJson('/data/idx.json');

export async function loadProduct(id) {
  const key = String(id);
  const shard = Number(key.slice(-4)) % SHARDS;
  const map = await fetchJson('/data/p/' + shard + '.json');
  return map[key] || null;
}

export async function loadProducts(ids) {
  const byShard = new Map();
  for (const id of ids) {
    const s = Number(String(id).slice(-4)) % SHARDS;
    if (!byShard.has(s)) byShard.set(s, []);
    byShard.get(s).push(String(id));
  }
  const out = new Map();
  await Promise.all(
    [...byShard.entries()].map(async ([s, list]) => {
      const map = await fetchJson('/data/p/' + s + '.json');
      for (const id of list) if (map[id]) out.set(id, map[id]);
    })
  );
  return out;
}

/* ------------------------------------------------------------- searching */

let indexPromise = null;

export function getIndex() {
  if (!indexPromise) {
    indexPromise = loadIndex().then((rows) =>
      rows.map((r) => {
        const [id, name, brand, cat, price, list, key] = r;
        const norm = strip(name);
        return { id, name, brand, cat, price, list, key, norm };
      })
    );
  }
  return indexPromise;
}

export function strip(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function searchProducts(index, query, limit = 60) {
  const q = strip(query).trim();
  if (!q) return [];
  const words = q.split(/\s+/).filter(Boolean);
  const scored = [];
  for (const p of index) {
    let score = 0;
    let ok = true;
    for (const w of words) {
      const at = p.norm.indexOf(w);
      if (at === -1) {
        if (strip(p.brand).includes(w)) {
          score += 2;
          continue;
        }
        ok = false;
        break;
      }
      score += at === 0 ? 8 : /[^a-z0-9]/.test(p.norm[at - 1]) ? 5 : 2;
    }
    if (!ok) continue;
    scored.push([score + (p.list > p.price ? 1 : 0), p]);
  }
  scored.sort((a, b) => b[0] - a[0] || a[1].price - b[1].price);
  return scored.slice(0, limit).map((x) => x[1]);
}

/* --------------------------------------------------------------- helpers */

export function catTrail(cats, id) {
  const stack = [];
  const walk = (nodes) => {
    for (const n of nodes) {
      if (n.id === id) {
        stack.push(n);
        return true;
      }
      if (n.ch && walk(n.ch)) {
        stack.unshift(n);
        return true;
      }
    }
    return false;
  };
  walk(cats);
  return stack;
}

export function findCat(cats, id) {
  for (const n of cats) {
    if (n.id === id) return n;
    const hit = n.ch && findCat(n.ch, id);
    if (hit) return hit;
  }
  return null;
}

export function flattenCats(cats, depth = 0, acc = []) {
  for (const n of cats) {
    acc.push({ ...n, depth });
    if (n.ch) flattenCats(n.ch, depth + 1, acc);
  }
  return acc;
}

