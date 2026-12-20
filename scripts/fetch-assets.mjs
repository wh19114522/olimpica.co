#!/usr/bin/env node
/** Download the static brand/marketing assets the clone needs into public/assets/img. */
import fs from 'node:fs';
import path from 'node:path';

const OUT = 'public/assets/img';
fs.mkdirSync(OUT, { recursive: true });

const A = 'https://olimpica.vtexassets.com';
const T = `${A}/assets/vtex/assets-builder/olimpica.theme`;
const FM = `${A}/assets/vtex.file-manager-graphql/images`;
const fmi = (id, hash, ext) => `${FM}/${id}___${hash}.${ext}`;

/** name → [url, ...fallbacks] */
const manifest = {
  // fonts
  'olimpica-regular.woff2': [`${T}/8.0.68/fonts/Olimpica-Regular___c0fd11ae32b2f6e9a528900021ce07bf.woff2`],
  'olimpica-medium.woff2': [`${T}/8.0.68/fonts/Olimpica-Medium___9d74c692316a9f5fa65a82d48a8fb30d.woff2`],
  'olimpica-semibold.woff2': [`${T}/8.0.68/fonts/Olimpica-SemiBold___920b3d24b79327f6e244579f9d8dd10a.woff2`],
  'olimpica-bold.woff2': [`${T}/8.0.68/fonts/Olimpica-Bold___50f9ff6e922a26187bf25bf78242787c.woff2`],
  'olimpica-xbold.woff2': [`${T}/8.0.68/fonts/Olimpica-ExtraBold___4fae7079e298f93eb1460fc2135be0a1.woff2`],

  // logos
  'logo-header.svg': [`${A}/arquivos/header_logo_olimpica_v3.svg`],
  'logo-footer.svg': [`${T}/5.9.56/images/footer/logo-olimpica-footer___48c7c65972008764089c7627f77372e6.svg`],
  'brand-olimpica.svg': [`${A}/arquivos/brand-header-olimpica.svg`],
  'brand-serifinanza.svg': [`${A}/arquivos/brand-header-serfinanza.svg`],
  'brand-viajes.svg': [`${A}/arquivos/brand-header-viajes-olimpica.svg`],
  'brand-junior.svg': [`${A}/arquivos/brand-header-junior-v2.svg`],
  'brand-la-economia.svg': [`${A}/arquivos/brand-header-la-economia.svg`],
  'brand-isimo.svg': [`${A}/arquivos/brand-header-isimo.svg`],
  'logo-flash.svg': [`${A}/arquivos/logo-flash.svg`],
  'logo-tc.svg': [`${A}/arquivos/TC-olimpica.svg`],

  // ui icons
  'icon-menu.svg': [`${T}/8.0.68/images/home/icon-menu___95ac209859e425bf58f9a5a59c69fd95.svg`],
  'icon-search.svg': [`${T}/5.9.66/images/home/icon-search___d96e993e37e7fe503e4118bf4b81d2e2.svg`],
  'icon-cart.svg': [`${T}/8.0.68/images/home/icon-shopping-cart___554a975ad8abdc1120d0b90508c503a5.svg`],
  'icon-user.svg': [`${T}/8.0.68/images/home/icon-user___dae6912314e5fe6e44eea1be0e68c3b3.svg`],
  'icon-wishlist.svg': [`${T}/8.0.68/images/home/icon-wishlist___439724c27f6c4c5d95c88d9220e9f1e3.svg`],
  'icon-pin.png': [`https://qaolimpica.vtexassets.com/arquivos/location_pin.png`],
  'icon-shipping.svg': [`${A}/arquivos/local-shipping.svg`],
  'icon-arrow.svg': [`${T}/8.0.68/images/arrow-carousel-right___9f55ffccf571f134d0d070f3d064a663.svg`],
  'icon-arrow-left.svg': [`${T}/8.0.68/images/arrow-carousel-left___9f55ffccf571f134d0d070f3d064a663.svg`],

  // nav tiles
  'nav-supermercado.png': [fmi('eaec11f6-505d-4538-84e8-30f758d79ebb', '5096ffbcb3e31543e4329f9496450e2d', 'png')],
  'nav-medicamentos.png': [fmi('bfead418-e4bd-4a1e-9e40-aa999f429c2b', '1b59414bb9b1e304454d8b40a9c9343e', 'png')],
  'nav-electro.png': [fmi('8c67af3d-5644-4f23-af12-c826b5411827', 'a9bf570bd9f18c2614f296ce45b87b42', 'png')],
  'nav-hogar.png': [fmi('f49d93da-1e44-4ffa-9f05-1b3e174704bb', '9706aa398f32fb65a27aadf40ed81344', 'png')],

  // category grid
  'grid-cuidado.png': [fmi('5ae28e43-e14d-4c2d-96a5-9caec07abbb9', '5deb972d654a5698ed1ebebba6bb6d43', 'jpg')],
  'grid-licores.png': [fmi('ab9f2c1e-4bac-42ff-8fd0-8653cbb8dd6f', '27ed4001188b7127054754bd9dfc6f18', 'png')],
  'grid-frutas.png': [fmi('42de4155-e0c2-43a4-8077-929ce2aa704a', 'a9717805059f967027987784556035fb', 'png')],
  'grid-aseo.png': [fmi('a8d988fa-f4a7-443d-b83a-9a5b7b84d62b', 'fce0322b28a32cc1566c042609669712', 'png')],
  'grid-electro.png': [fmi('b329046d-e17a-432e-97a2-069305f379d7', '84dd2c8f6d3fac5e7b04fe35cfacb783', 'png')],
  'grid-impresoras.png': [fmi('14778f99-761c-45b2-9ffb-c22a67b7d430', '0eba0597304595d6e9eafc6c6a2645a9', 'png')],
  'grid-celulares.png': [fmi('a445c0d1-4af1-459c-9ca2-76e4ee226c55', '638663eab186c1326d1576f65cd4a944', 'png')],
  'grid-tv.png': [fmi('424f473b-d35a-45a3-8e03-b7457ddd8d5e', 'ae3d144fa4d5a510f03c2149b3c8c2f7', 'png')],
  'grid-cocina.png': [fmi('3498835b-2d18-4267-99a5-1ec461b46ee8', '2509cd73eb1b90b9e72de46fa6cdbd7d', 'png')],
  'grid-ofertas.png': [fmi('77372ab1-115e-48eb-9260-c0727d573d83', '1fb4b4f581f2067ffbb4c132238859fa', 'png')],
  'grid-aires.png': [fmi('7776388f-d7df-4970-87c1-5ecdbc7e7fef', 'd546aca038118cbd78358e25b41dd1b9', 'png')],
  'grid-informatica.png': [fmi('089bf695-91c0-40f4-862f-0836cdf97ed0', '7fada64dfe1a3d9dc3fcb920d456c188', 'png')],

  // maxi banners 1920x452
  'banner-01.jpg': [fmi('b660ff87-634d-4a01-9ee2-332c87ebc91b', 'bef89ca5c5675ed2b015cceab7f51ea5', 'jpg')],
  'banner-02.png': [fmi('c3846170-7e9c-494f-8e01-8ba749ecb13e', 'ec57779bdf5980aeb42bf4103659306a', 'png')],
  'banner-03.jpg': [fmi('867ad372-877e-4683-b859-849532e28772', '616d8b1a220bb272630932aea1c3a879', 'jpg')],
  'banner-04.png': [fmi('540e6d6d-1376-4fbc-9f57-68d874f725d6', '357e2c59882cc6d59723642280aa91d3', 'png')],
  'banner-05.png': [fmi('9f27e558-ec59-4fb5-85df-08cc439a706e', 'fdb468382ea4ce2f673c19f5c52e1e73', 'png')],
  'banner-06.jpg': [fmi('e0e5fbe6-5434-4442-b8f7-4f7177087203', '5c3f1429ebe8567e8e9c15a0ac9de408', 'jpg')],
  'banner-07.png': [fmi('ccbcc695-efe4-4bc6-911d-1b970d4238f8', '7b20c7e5c99f0b65080b22b2520452d1', 'png')],
  'banner-08.jpg': [fmi('33d10125-ff20-42e3-82ea-351860602ed4', '5bb1f35ab459da6430deabcf1d7823b9', 'jpg')],
  'banner-09.png': [fmi('f5b8ee8a-979f-4fbb-894f-52aee08ecd05', 'b586a3d41ef017756c56c515949ff8aa', 'png')],
  'banner-10.jpg': [fmi('3087b901-9e72-4a41-8f2b-5984bda70712', '937d124188e9fdfc38b01432fa4a630d', 'jpg')],
  'banner-11.jpg': [fmi('ec311d95-2242-4f2b-88c3-edb203cdc2fd', '21f00382f3b0e9a4e23f3302c1dd4dc2', 'jpg')],
  'banner-12.png': [fmi('6efe1e03-4782-4f3b-b838-e673fcab72a9', '357e2c59882cc6d59723642280aa91d3', 'png')],
  'banner-13.png': [fmi('26df479d-6d52-4e0d-b394-661e75212979', 'b92f2a0831d36ee6ab5127807849ea49', 'png')],

  // promo strips / tiles
  'strip-01.png': [fmi('c22cbdf6-fa1e-4ac2-af2d-48e5a980296e', 'c297e062b2483c57e4550316ba81c185', 'png')],
  'strip-02.png': [fmi('9e4293da-12e7-4083-84e9-15523880c083', '396ffd0b8518079b9e0c710abd17a76c', 'png')],
  'tile-wide-01.png': [fmi('288a4378-58ef-4a69-981f-89609eefc1f0', '4ce0bb2d298b13524d99287073a7c75f', 'png')],
  'tile-wide-02.png': [fmi('397a0d0d-c1b9-42bb-8bb8-d3015b7c4152', '37e4facd6dd0a6ae05b19a55bb7d895b', 'png')],
  'hero-01.jpg': [fmi('2a91292a-7cac-4b71-86ee-ed1541c7c80a', '4274f2fe741b6cd516067a5ddab64aa2', 'jpg')],
  'hero-02.jpg': [fmi('a963ad2a-a2a6-495c-9c3c-43a1052be524', '451dbbb093c104b881808916f7f4ed64', 'jpg')],
  'hero-03.png': [fmi('5b88ba98-80d3-4586-8e36-d97fbdfedcfa', '5ae8eb4dafb88938052e7795043e7056', 'png')],
  'hero-04.jpg': [fmi('363f2097-3c9b-49ff-a2b6-4e3abc434ca4', 'bb65ae59ebe15450b5793616ae496fb4', 'jpg')],
  'promo-01.png': [fmi('778a2999-d8fb-44b6-af2d-63778dabf426', '78acb4903c41a1b83ce6a4f4e74ca734', 'png')],
  'promo-02.png': [fmi('c6cb45d6-ae51-4cd2-94b0-911e4231d4a6', '963f4d049e7ef4cc9ad3437987ea1346', 'png')],
  'promo-03.png': [fmi('6dacabfe-77bc-4ab5-a9f2-730dfda5f602', '0cb27be01cad80874f4719a3e2817a99', 'png')],
  'promo-04.png': [fmi('560bed6b-5b69-4eb6-9cae-31588fb59377', 'a8bd4970e50c928f7351dc265a5f9664', 'png')],
  'promo-05.jpg': [fmi('88ce7cde-47d1-414c-af13-8ab30fedfe14', 'fc228793cdf0a71c449232f7f9dd9a1d', 'jpg')],
  'card-01.png': [fmi('ad8d5967-885b-4da1-aec8-c4ebaac670de', '28747b2856c4d243dfb9b998d7f57e6c', 'png')],
  'card-02.png': [fmi('79bc58ed-c5eb-43f8-a00f-6e344c2c1f35', '453c3949156f8b21e8b991dc541b8a83', 'png')],
  'card-03.png': [fmi('bea4cb52-389e-4724-ac3c-000c55eb5bd7', '4bfdb0ae9b2ddbf07dfa0d6db08fe0cf', 'png')],
  'card-04.png': [fmi('49e65204-6776-4900-9b8a-17efc0872382', '8282c6794f640825c6aed830cc881d6e', 'png')],
  'card-05.png': [fmi('7ef377ce-b316-443f-91f9-d321a1f351c3', 'a5a0242f4f926bd9f2ad488fe812632c', 'png')],
  'card-06.png': [fmi('cf295a3b-0e5a-4cf8-87bd-588beb1fcce2', '3d3f10911d600a3ef692554c63227389', 'png')],
  'card-07.png': [fmi('b59fceef-6e6a-4847-8acc-a6fadd6f5796', '76b0ac41a2b01a2ed7b2d12c42c98d75', 'png')],
  'card-08.png': [fmi('e865a1fb-8f07-4c86-b913-5d32247eae89', '62e99367a58b6572ad2e8bcdaae57211', 'png')],

  // footer
  'app-google-play.svg': [`${T}/5.9.56/images/footer/google-play___bfd56442862793286e642bff1f6c31b3.svg`],
  'app-apple.svg': [`${T}/5.9.56/images/footer/apple-store___45a92fcc686c5e8455911739eedd123e.svg`],
  'img-stores.png': [fmi('6109e38a-3bbd-49e3-93df-691b93f48507', '511a6896eceb4abd871a8ab822a957b2', 'png')],
  'img-app.png': [`${A}/arquivos/13052025_label_lanzamiento_app.png`],
};

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

let ok = 0;
const failed = [];
const entries = Object.entries(manifest);
await Promise.all(
  Array.from({ length: 6 }, async () => {
    while (entries.length) {
      const [name, urls] = entries.shift();
      let saved = false;
      for (const url of urls) {
        try {
          const r = await fetch(url, { headers: { 'user-agent': UA, referer: 'https://www.olimpica.com/' } });
          if (!r.ok) continue;
          const buf = Buffer.from(await r.arrayBuffer());
          if (buf.length < 120) continue;
          fs.writeFileSync(path.join(OUT, name), buf);
          ok++;
          saved = true;
          break;
        } catch {}
      }
      if (!saved) failed.push(name);
    }
  })
);
console.log(`downloaded ${ok}/${ok + failed.length}`);
if (failed.length) console.log('FAILED:', failed.join(', '));
