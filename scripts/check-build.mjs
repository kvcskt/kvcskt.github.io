import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const origin = 'https://katakovacs.com';
const pages = readdirSync('webflow', { recursive: true }).filter((file) =>
  file.endsWith('.html'),
);
const expectedURLs = new Set();
const broken = new Set();
const fileExists = (file) => existsSync(file) && statSync(file).isFile();

assert(
  pages.length > 0,
  'The Webflow export should contain at least one page.',
);

for (const page of pages) {
  const html = readFileSync(join('dist', page), 'utf8');
  const route = page === 'index.html' ? '/' : `/${page.slice(0, -5)}`;
  expectedURLs.add(new URL(route, origin).href);
  assert.match(html, /<main\b/, page);
  assert.equal(
    (html.match(/<h1\b/g) ?? []).length,
    1,
    `${page} should have one h1`,
  );
  assert(
    !/jquery|\/js\/webflow\.js/.test(html),
    `${page} still loads the legacy runtime`,
  );

  for (const [, attr, value] of html.matchAll(
    /\b(href|src|srcset|poster|data-animation)="([^"]+)"/g,
  )) {
    const urls =
      attr === 'srcset'
        ? value.split(',').map((entry) => entry.trim().split(/\s+/)[0])
        : [value];

    for (const value of urls) {
      const url = new URL(
        value.replaceAll('&amp;', '&'),
        new URL(route, origin),
      );
      if (url.origin !== origin) continue;
      const path = decodeURIComponent(url.pathname);
      const target = [path, `${path}.html`, `${path}/index.html`]
        .map((path) => join('dist', path))
        .find(fileExists);
      if (!target) broken.add(`${page}: ${value}`);
      if (target?.endsWith('.html') && url.hash) {
        const fragment = decodeURIComponent(url.hash.slice(1));
        if (!readFileSync(target, 'utf8').includes(`id="${fragment}"`))
          broken.add(`${page}: ${value}`);
      }
    }
  }
}

const sitemap = readFileSync('dist/sitemap.xml', 'utf8');
assert.deepEqual(
  new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url)),
  expectedURLs,
);
assert.deepEqual([...broken], [], 'Broken local links or assets');

const coverPage = readFileSync('dist/work/cinema-riffraff-houdini.html', 'utf8');
const cover = coverPage.match(/<img\b[^>]*alt="Original hero of the website of Cinema Riffraff\/Houdini"[^>]*>/)?.[0];
const variants = [...(cover ?? '').matchAll(/(\/_astro\/[^", ]+\.webp) (\d+)w/g)];
assert(variants.length > 1, 'The cover should have multiple responsive sizes');
const master = readFileSync('src/assets/images/KataKovacs_Riffraff_original.jpg');
assert.deepEqual(readFileSync('dist/images/KataKovacs_Riffraff_original.jpg'), master);
const [, url, width] = variants[0];
const thumbnail = readFileSync(join('dist', url));
assert(thumbnail.length < master.length);
assert.equal((await sharp(thumbnail).metadata()).width, Number(width));

const about = readFileSync('dist/about.html', 'utf8');
const animated = about.match(/\/_astro\/about\.[^" ,]+\.webp/)?.[0];
assert(animated, 'The About portrait should have a generated animation');
assert((await sharp(join('dist', animated)).metadata()).pages > 1);
assert.equal((await sharp('dist/images/about-still.webp').metadata()).pages ?? 1, 1);

console.log(
  `Verified ${pages.length} routes, the sitemap, local assets, and generated images.`,
);
