# Kata Kovács — portfolio

The site is built with Astro and Tailwind CSS v4. The original, untouched Webflow export is in `webflow/`; it isn't part of the Astro build.

See [AUDIT.md](AUDIT.md) for the cleanup findings and pre-commit checklist.

## Run locally

Use a current Node.js LTS release (22.23.4 or newer).

```sh
npm ci
npm run dev
```

`npm run build` writes the static site to `dist/`. Run `npm test` after building to verify that the original routes and internal assets are present, or `npm run preview` to browse the production build.

## Compare with the Webflow export

```sh
npx playwright install chromium  # Skip if using CHROMIUM_PATH=/path/to/chromium
npm run build
npm run visual:diff
```

Open `.visual-diff/index.html` in a browser. Each original route has full-page Webflow, Astro, and highlighted diff PNGs at 390 px and 1440 px. The report is generated locally and is not deployed. Captures use reduced motion and posters; external embeds are excluded.

## Edit the portfolio

- `src/pages/`: pages and case-study content. Each file maps to its public URL.
- `src/data/`: curated work lists, archive links, and film gallery metadata.
- `src/layouts/` and `src/components/`: the site shell, project layout, navigation, galleries, and media.
- `src/styles/global.css`: the Tailwind theme and base styles. See [DESIGN.md](DESIGN.md) for the token roles.
- `src/assets/images/`: one full-quality master per image. Use its `/images/<filename>` path with `ResponsiveImage` (or `LightboxImage` for galleries). Set `sizes` when the image isn't full-width. Astro generates responsive WebP or AVIF files at build time; don't check in resized copies. Lightboxes and direct links to original images still use `/images/<filename>`. Old Webflow thumbnail files remain in the backup only.
- `public/`: passthrough assets such as SVGs, icons, videos, fonts, and PDFs. The build keeps the legacy `.html` filenames; the site links to their extensionless counterparts.

## Publish

In GitHub, set **Settings → Pages → Source** to **GitHub Actions**, then run the **Deploy Astro to GitHub Pages** workflow from the branch you want to publish. Keep the existing `katakovacs.com` custom-domain setting. If publishing elsewhere, serve `dist/` and enable clean URLs backed by `.html` files.
