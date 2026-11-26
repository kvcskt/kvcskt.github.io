# Portfolio design tokens

The Astro site preserves the Webflow portfolio's editorial layout: white canvas, dark ink, large condensed headlines, hairline rules, and artwork at the center of each page. The original export is in `webflow/`.

| Tailwind tokens | Use |
| --- | --- |
| `paper`, `ink` | Page and text; reverse them for the full-screen menu and contact footer. |
| `olive`, `olive-muted` | Text links and secondary dates. |
| `cream`, `peach` | Contact links on dark backgrounds and the gallery frame background. |
| `rule`, `muted` | Tag outlines and secondary labels, respectively. |
| `font-sans`, `font-display` | Monument for body copy, Monument Condensed for headlines. |
| `text-display`, `text-project`, `text-section`, `text-subhead` | Wide display, case study title, section heading, and subheading. Use responsive variants on smaller screens. |
| `gutter`, `header`, `editorial-gap` | Page inset, fixed navigation height, and two-column gap. |
| `compact`, `tablet`, `desktop`, `wide`, `canvas` | Breakpoints at 480, 768, 992, 1440, and 1920 px. |

Tokens live in `src/styles/global.css` under Tailwind v4’s `@theme`. Use utilities in templates and share repeated markup through Astro components. Keep one-off colors and layouts local to the case study rather than adding them to the global theme.

Use the original media and preserve its aspect ratio. Reserve image dimensions and lazy-load below-the-fold media. Use native links and buttons, visible focus, keyboard support for dialogs, and reduced-motion alternatives for animation.
