import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { copyFile, mkdir, readdir, stat, writeFile } from 'node:fs/promises';
import { basename, join, resolve, sep } from 'node:path';
import { chromium } from 'playwright';
import sharp from 'sharp';

const out = '.visual-diff';
const viewports = [{ width: 390, height: 844 }, { width: 1440, height: 950 }];
const roots = { webflow: resolve('webflow'), astro: resolve('dist') };
const pageFiles = (await readdir(roots.webflow, { recursive: true })).filter((file) => file.endsWith('.html')).sort();
assert(pageFiles.length, 'No Webflow pages found');
for (const file of pageFiles) {
  assert.match(file, /^(?:[a-z0-9-]+\/)*[a-z0-9-]+\.html$/);
  assert((await stat(join(roots.astro, file))).isFile(), `Build Astro before capturing ${file}`);
}
const jquery = createRequire(import.meta.url).resolve('jquery/dist/jquery.min.js');
const localVideos = await readdir(join(roots.webflow, 'videos'));
const stills = new Map();

async function loadSnapshot(browser, site, file, viewport, path) {
  const root = roots[site];
  const origin = `http://${site}.snapshot.test`;
  const issues = new Set();
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce', serviceWorkers: 'block' });
  try {
    await context.route('**/*', async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (request.resourceType() === 'media') return route.abort();
      if (url.hostname === 'd3e54v103j8qbb.cloudfront.net' && /^\/js\/jquery-3\.5\.1\./.test(url.pathname)) {
        return route.fulfill({ path: jquery, headers: { 'access-control-allow-origin': '*' } });
      }
      if (url.hostname === 'ajax.googleapis.com' && url.pathname.includes('/webfont/')) {
        return route.fulfill({ contentType: 'application/javascript', body: 'window.WebFont = { load() {} };' });
      }
      const pathname = decodeURIComponent(url.pathname).normalize('NFC');
      if (url.hostname === 'uploads-ssl.webflow.com' && pathname.endsWith('-poster-00001.jpg')) {
        const name = basename(pathname).replace(/^[a-f0-9]+_/, '').replaceAll(' ', '-');
        if (localVideos.includes(name)) return route.fulfill({ path: join(roots.webflow, 'videos', name) });
      }
      if (url.origin !== origin) {
        if (['document', 'image'].includes(request.resourceType())) issues.add(`External asset not captured: ${url.hostname}${url.pathname}`);
        return request.resourceType() === 'document'
          ? route.fulfill({ contentType: 'text/html', body: '' })
          : route.abort();
      }
      const asset = resolve(root, `.${pathname === '/' ? '/index.html' : pathname}`);
      if (!asset.startsWith(`${root}${sep}`) || !(await stat(asset).catch(() => null))?.isFile()) {
        issues.add(`Missing local file: ${pathname}`);
        return route.fulfill({ status: 404, body: 'Not in snapshot' });
      }
      if (asset.endsWith('.gif')) {
        if (!stills.has(asset)) stills.set(asset, sharp(asset).png().toBuffer());
        return route.fulfill({ contentType: 'image/png', body: await stills.get(asset) });
      }
      return route.fulfill({ path: asset });
    });
    const page = await context.newPage();
    const response = await page.goto(`${origin}/${file}`, { waitUntil: 'load' });
    assert(response?.ok(), `Could not load ${site}/${file}`);
    if (site === 'webflow') {
      assert(await page.evaluate(() => !!window.jQuery && !!window.Webflow?.require), 'Webflow scripts did not load');
      // A full-page screenshot shows sections that would normally reveal as you scroll.
      await page.addStyleTag({ content: `
        .body-background :is(.profice-pic, .hello, .about-me-pic, .h1-dark-green,
          p.undefined, .h1-title, .project-cover, .portfolio-item-details, .portfolio-item-cover.large),
        .body-background .grid.b-border.u-mb-5.about :is(.h2, .studies-block) {
          opacity: 1 !important;
          transform: none !important;
        }
      ` });
    }
    await page.addStyleTag({ content: `
      html { scroll-behavior: auto !important; }
      .section.placeholder { display: none !important; }
      #contact1.section.contact, body > footer { position: relative !important; inset: auto !important; }
    ` });
    await page.evaluate(async () => {
      const images = [...document.images].filter((img) => img.getClientRects().length);
      for (const img of images) img.loading = 'eager';
      await Promise.allSettled([document.fonts.ready, ...images.map((img) => img.decode())]);
      // Visit below-the-fold content so Webflow can finish scroll-triggered reveals.
      for (let top = 0; top < document.documentElement.scrollHeight; top += innerHeight * 0.8) {
        window.scrollTo(0, top);
        await new Promise(requestAnimationFrame);
      }
      window.scrollTo(0, 0);
    });
    await page.waitForLoadState('networkidle');
    if (site === 'webflow') {
      await page.evaluate(() => {
        const lottie = window.Webflow?.require('lottie');
        for (const el of document.querySelectorAll('[data-animation-type="lottie"][data-src$=".json"]')) {
          lottie?.createInstance(el)?.stop();
        }
      });
    }
    const pixels = await page.screenshot({ path, fullPage: true, animations: 'disabled', caret: 'hide' });
    const { width, height } = await sharp(pixels).metadata();
    return { width, height, path, issues: [...issues].sort() };
  } finally {
    await context.close();
  }
}

function highlightChanges(before, after) {
  let changed = 0;
  for (let i = 0; i < after.length; i += 3) {
    const r = after[i], g = after[i + 1], b = after[i + 2];
    const delta = Math.max(Math.abs(r - before[i]), Math.abs(g - before[i + 1]), Math.abs(b - before[i + 2]));
    if (delta > 24) {
      changed++;
      after[i] = 155 + r * 0.39;
      after[i + 1] = g * 0.34;
      after[i + 2] = 91 + b * 0.52;
    } else {
      const gray = 160 + (r * 0.21 + g * 0.72 + b * 0.07) * 0.37;
      after[i] = after[i + 1] = after[i + 2] = gray;
    }
  }
  return changed;
}
assert.equal(highlightChanges(Buffer.from([255, 255, 255, 0, 0, 0]), Buffer.from([230, 255, 255, 24, 0, 0])), 1);

async function makeDiff(before, after, path) {
  const width = Math.max(before.width, after.width);
  const height = Math.max(before.height, after.height);
  const pad = (image) => sharp(image.path).flatten({ background: 'white' }).extend({
    right: width - image.width, bottom: height - image.height, top: 0, left: 0, background: 'white',
  }).raw().toBuffer();
  const [original, current] = await Promise.all([pad(before), pad(after)]);
  const changed = highlightChanges(original, current);
  await sharp(current, { raw: { width, height, channels: 3 } }).png().toFile(path);
  return { path, width, height, percent: (100 * changed / (width * height)).toFixed(1) };
}

const escape = (text) => text.replace(/[&<>]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[char]);
const html = (title, body, prefix = '') => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · Portfolio visual diffs</title><link rel="stylesheet" href="${prefix}report.css"></head>
<body><main>${body}</main></body></html>`;
const slugFor = (file) => file.slice(0, -5).replaceAll('/', '--');
const routeFor = (file) => file === 'index.html' ? '/' : `/${file.slice(0, -5)}`;
const files = [...pageFiles].sort((a, b) => routeFor(a).localeCompare(routeFor(b)));

async function compare(browser, file, viewport) {
  const slug = `${slugFor(file)}-${viewport.width}`;
  const dir = join(out, 'pages', slug);
  await mkdir(dir, { recursive: true });
  const [before, after] = await Promise.all([
    loadSnapshot(browser, 'webflow', file, viewport, join(dir, 'webflow.png')),
    loadSnapshot(browser, 'astro', file, viewport, join(dir, 'astro.png')),
  ]);
  const diff = await makeDiff(before, after, join(dir, 'diff.png'));
  const figure = (name, image) => `<figure><figcaption><strong>${name}</strong><span>${image.width} × ${image.height} px</span>
    <a href="${slug}/${basename(image.path)}">Open full-size PNG</a></figcaption>
    <img src="${slug}/${basename(image.path)}" alt="Full-page ${name} for ${routeFor(file)}" style="width:${100 * image.width / diff.width}%"></figure>`;
  const warnings = [...before.issues.map((s) => `Webflow · ${s}`), ...after.issues.map((s) => `Astro · ${s}`)];
  const other = viewports.find(({ width }) => width !== viewport.width);
  await writeFile(join(out, 'pages', `${slug}.html`), html(routeFor(file), `
    <header><nav><a href="../index.html">All routes</a><a href="${slugFor(file)}-${other.width}.html">Compare at ${other.width} px</a></nav>
    <h1>${routeFor(file)}</h1>
    <p>${viewport.width} px viewport · ${diff.percent}% of pixels changed · Page height ${before.height} → ${after.height} px</p>
    <p>Magenta marks changed pixels. A small layout shift can move everything below it.</p>
    ${warnings.length ? `<details><summary>${warnings.length} capture notes</summary><ul>${warnings.map((note) => `<li>${escape(note)}</li>`).join('')}</ul></details>` : ''}</header>
    <div class="compare">${figure('Webflow', before)}${figure('Astro', after)}${figure('Pixel diff', diff)}</div>`, '../'));
  console.log(`${routeFor(file)} · ${viewport.width}px · ${diff.percent}% changed${warnings.length ? ` · ${warnings.length} notes` : ''}`);
  return { slug, percent: diff.percent, warnings: warnings.length };
}

await mkdir(out, { recursive: true });
await copyFile(new URL('./visual-diff.css', import.meta.url), join(out, 'report.css'));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
try {
  const columns = await Promise.all(viewports.map(async (viewport) => {
    const runs = [];
    for (const file of files) runs.push(await compare(browser, file, viewport));
    return runs;
  }));
  await writeFile(join(out, 'index.html'), html('All routes', `
    <header><h1>Full-page visual diffs</h1>
    <p>Webflow export → Astro build · ${files.length} routes · Chromium</p>
    <p>Open a comparison to see both snapshots and the highlighted pixel diff. Percentages measure pixels, not regressions.</p></header>
    <table><thead><tr><th scope="col">Route</th><th scope="col">Mobile · 390 px</th><th scope="col">Desktop · 1440 px</th></tr></thead>
    <tbody>${files.map((file, i) => `<tr><th scope="row">${routeFor(file)}</th>${columns.map((column, j) => {
      const { slug, percent, warnings } = column[i];
      return `<td><a href="pages/${slug}.html" aria-label="Compare ${routeFor(file)} at ${viewports[j].width} pixels: ${percent}% changed">${percent}% changed</a>${warnings ? `<small>${warnings} ${warnings === 1 ? 'note' : 'notes'}</small>` : ''}</td>`;
    }).join('')}</tr>`).join('')}</tbody></table>
    <p class="footnote">Captured offline with reduced motion, static image frames, and video posters. Scroll reveals are shown in their visible state, and contact sections are placed at the end. Third-party embeds are not captured.</p>`));
  console.log(`Open ${join(out, 'index.html')}`);
} finally {
  await browser.close();
}
