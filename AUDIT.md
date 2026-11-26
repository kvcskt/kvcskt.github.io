# Portfolio audit

The repo builds a 24-page static Astro portfolio. This was a read-only review of the source and the build output for a small, single-maintainer site. `webflow/` is the migration baseline, and `.visual-diff/` is a generated local report. Neither is deployed.

## Must fix

1. **Wrong project media and prototype.** The [Zürich fountains case study](src/pages/work/zuerich-stadt-der-brunnen.astro) uses Cinema Riffraff screenshots, a Riffraff sharing image, and a Riffraff prototype link. This was inherited from Webflow. Keep the URL, but replace the media and link with the correct ones. Until then, remove the misleading prototype button.

## Should fix

2. **16 MB of exact duplicate images in the build.** [ResponsiveImage](src/components/ResponsiveImage.astro) imports every image master, while the [image route](src/pages/images/%5Bfile%5D.ts) publishes masters at their original URLs. The build contains 22 unreferenced, byte-for-byte copies under `dist/_astro/`. Move originals that never get resized to `public/images/` so their URLs and quality stay intact without a second copy. Another ~51 MB isn't referenced by the built pages, styles, or metadata; check for external links before removing any of it.
3. **A legacy draft is listed in the sitemap.** [Page 3](src/pages/work/page-3.astro) has an Urban Eye heading but Stories of Data content. It wasn't in the original sitemap. Keep the old URL working but exclude it from the new sitemap.
4. **The build test locks the sitemap to the Webflow export.** [The test](scripts/check-build.mjs) requires exact equality, so adding a valid new case study fails. Check legacy URL compatibility separately from the set of pages intended for indexing.
5. **The Work list and its search metadata repeat the same content.** [Work page metadata](src/pages/work.astro) includes Pikura, but [the visible list](src/data/work-projects.ts) doesn't. Build both from the same project list to remove about 50 lines and prevent further drift.

## Nice to have

6. **Repeated image defaults and margins.** Callers spell out lazy loading or async decoding 78 times even though `ResponsiveImage` already defaults to both for non-priority images. Sixteen cover wrappers restate their base mobile margin. Remove those redundancies before adding more components. The longer case studies are mostly content; they don't need a generic page builder.

Fix the wrong project links first, then remove the duplicate build assets. Roughly 130 lines can be removed without changing the site's design or dropping a dependency. `npm test` passed; external links and live deployment weren't tested.

## Before committing

| Keep in Git | Keep out of Git |
| --- | --- |
| Astro source, scripts, config, docs, `package.json`, and `package-lock.json` | `node_modules/` and Astro's `.astro/` cache |
| Full-quality image masters and intentionally public assets | `dist/`, generated image sizes, and `.visual-diff/` snapshots |
| The existing `webflow/` backup; keep it unchanged | Local `.env` files, logs, and new `.DS_Store` files |

- **The generated report is local.** It was about 281 MiB when checked and is already ignored. Commit the generator, not its output.
- **The backup already tracks `webflow/.DS_Store`.** Leave it untouched to preserve the export. Ignore rules prevent new copies from being added; they don't remove tracked ones. The old root copy is already marked for deletion.
- **Review what goes under `public/`.** Every file is published even if nothing links to it. The About page intentionally links two certificate PDFs. `public/Webflow_Partner_certification.pdf` is not linked in the Astro build; keep it only if its existing URL still matters. Confirm the PDFs can be shared as-is and that the font licenses permit web hosting and redistribution in the repository. Not deploying a file does not make it private if it is in a public Git repository or its history.
