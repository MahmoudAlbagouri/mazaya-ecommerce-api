/**
 * Fills the store with the starting catalog (catalog.json + images/) through
 * the API, so every rule of the API applies. Safe to run again: categories and
 * products that already exist (by slug) are left exactly as they are, so edits
 * made from the dashboard are never overwritten.
 *
 * Needs the API running on this machine and ADMIN_EMAIL / ADMIN_PASSWORD in .env
 * (or SEED_PASSWORD, when the password was changed since).
 *
 *   npm run db:seed
 */
import 'dotenv/config';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const uploads = resolve(here, '..', '..', 'uploads');
const catalog = JSON.parse(readFileSync(join(here, 'catalog.json'), 'utf8'));
const API = process.env.API_URL || `http://localhost:${process.env.PORT || 3008}`;
/** Pieces per product: a placeholder until the branch enters its real stock. */
const STARTING_STOCK = Number(process.env.SEED_STOCK ?? 30);

let token = '';
async function call(method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: {
      'content-type': 'application/json',
      lang: 'ar',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body && JSON.stringify(body),
  });
  const json = await res.json();
  if (res.status === 429) {
    console.log('Rate limited, waiting a minute...');
    await new Promise((ok) => setTimeout(ok, 61_000));
    return call(method, path, body);
  }
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status}: ${json.message}`);
  return json.data;
}

/** images/category-x.webp -> uploads/categories/x.webp, the rest -> uploads/products/. */
function storeImage(name) {
  const isCategory = name.startsWith('category-');
  const folder = isCategory ? 'categories' : 'products';
  const target = isCategory ? name.slice('category-'.length) : name;
  mkdirSync(join(uploads, folder), { recursive: true });
  const file = join(uploads, folder, target);
  if (!existsSync(file)) copyFileSync(join(here, 'images', name), file);
  return `${folder}/${target}`;
}

const session = await call('POST', '/auth/login', {
  email: process.env.ADMIN_EMAIL,
  password: process.env.SEED_PASSWORD || process.env.ADMIN_PASSWORD,
});
token = session.access_token;

const stored = new Map(readdirSync(join(here, 'images')).map((name) => [name, storeImage(name)]));
const image = (name) => {
  const path = stored.get(name);
  if (!path) throw new Error(`images/${name} is missing`);
  return path;
};

const ids = new Map((await call('GET', '/categories/admin/all')).map((c) => [c.slug, c.id]));
const created = { categories: 0, products: 0 };

for (const c of catalog.categories) {
  if (ids.has(c.slug)) continue;
  const saved = await call('POST', '/categories', {
    slug: c.slug,
    image: image(c.image),
    parentId: c.parent ? ids.get(c.parent) : null,
    order: c.order,
    showInHome: !c.parent,
    translations: [
      { languageCode: 'ar', name: c.name.ar },
      { languageCode: 'en', name: c.name.en },
    ],
  });
  ids.set(c.slug, saved.id);
  created.categories += 1;
}

const existing = new Set();
for (let page = 1; ; page += 1) {
  const { data, meta } = await call('GET', `/products/admin/all?limit=100&page=${page}`);
  data.forEach((p) => existing.add(p.slug));
  if (page >= meta.totalPages) break;
}

// Listings show the newest first, so the catalog is written from its end.
for (const p of [...catalog.products].reverse()) {
  if (existing.has(p.slug)) continue;
  await call('POST', '/products', {
    slug: p.slug,
    categoryId: ids.get(p.category),
    price: p.price,
    discountPrice: p.discountPrice,
    stock: STARTING_STOCK,
    mainImage: image(p.images[0]),
    gallery: p.images.slice(1).map(image),
    translations: [
      { languageCode: 'ar', ...p.ar },
      { languageCode: 'en', ...p.en },
    ],
  });
  created.products += 1;
}

await call('POST', '/auth/logout');
console.log(
  `Created ${created.categories} categories and ${created.products} products ` +
    `(${catalog.categories.length - created.categories} and ${catalog.products.length - created.products} were already there).`,
);
