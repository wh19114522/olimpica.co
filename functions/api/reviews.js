/**
 * GET /api/reviews?id=<productId>
 *
 * Devuelve la calificación REAL del producto según la app
 * `vtex.reviews-and-ratings` de olimpica.com (consultas persistidas públicas).
 * Si el producto no tiene evaluaciones devuelve total 0 y el front no muestra
 * estrellas, igual que la tienda original.
 */

const HOST = 'https://www.olimpica.com';
const AVG_HASH = '206747751fcb514a87ebba4fe89e8d26250e7a759bdf24a83f8055b8cdf2d06d';
const TOTAL_HASH = 'a626a91c1e3cfc874e72632c0768c5033720c1f322a01562a4ea5d0191d4179b';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'public, max-age=3600',
  'access-control-allow-origin': '*',
};

function gqlUrl(operationName, hash, productId) {
  const extensions = {
    persistedQuery: {
      version: 1,
      sha256Hash: hash,
      sender: 'vtex.reviews-and-ratings@3.x',
      provider: 'vtex.reviews-and-ratings@3.x',
    },
  };
  return (
    `${HOST}/_v/public/graphql/v1?workspace=master&maxAge=30&appsEtag=remove` +
    `&domain=store&locale=es-CO&operationName=${operationName}` +
    `&extensions=${encodeURIComponent(JSON.stringify(extensions))}` +
    `&variables=${encodeURIComponent(JSON.stringify({ productId }))}`
  );
}

export const onRequestGet = async ({ request }) => {
  const cache = caches.default;
  const cacheKey = new Request(request.url, { method: 'GET' });
  const cached = await cache.match(cacheKey);
  if (cached) return cached;

  const id = new URL(request.url).searchParams.get('id') || '';
  if (!/^\d{1,20}$/.test(id)) {
    return new Response(JSON.stringify({ total: 0, average: 0, stars: null }), { status: 200, headers: HEADERS });
  }

  const empty = { total: 0, average: 0, stars: null, productId: id };
  try {
    const [avgRes, totalRes] = await Promise.all([
      fetch(gqlUrl('AverageRatingByProductId', AVG_HASH, id), { headers: { 'user-agent': UA, accept: 'application/json' } }),
      fetch(gqlUrl('TotalReviewsByProductId', TOTAL_HASH, id), { headers: { 'user-agent': UA, accept: 'application/json' } }),
    ]);
    const avgJson = avgRes.ok ? await avgRes.json() : null;
    const totalJson = totalRes.ok ? await totalRes.json() : null;
    const avg = avgJson?.data?.averageRatingByProductId;
    const total = Number(totalJson?.data?.totalReviewsByProductId) || 0;
    if (!avg || !total) {
      return new Response(JSON.stringify({ ...empty, total }), { status: 200, headers: HEADERS });
    }
    const payload = 
      JSON.stringify({
        productId: id,
        total,
        average: Number(avg.average) || 0,
        stars: {
          5: Number(avg.starsFive) || 0,
          4: Number(avg.starsFour) || 0,
          3: Number(avg.starsThree) || 0,
          2: Number(avg.starsTwo) || 0,
          1: Number(avg.starsOne) || 0,
        },
      });
    const res = new Response(payload, { status: 200, headers: { ...HEADERS, 'cache-control': 'public, max-age=21600' } });
    await cache.put(cacheKey, res.clone());
    return res;
  } catch {
    return new Response(JSON.stringify(empty), { status: 200, headers: HEADERS });
  }
};

