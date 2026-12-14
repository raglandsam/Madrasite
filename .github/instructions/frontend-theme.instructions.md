---
name: Madrasite frontend theme
description: Preserve and review Madrasite's light and dark visual themes when changing frontend or map styling.
applyTo: 'app/src/**/*.css,app/src/**/*.tsx,app/src/features/map/**/*.ts,app/src/features/issues/**/*.ts'
---

# Madrasite frontend theme

Before changing frontend colors or visual states, inspect the existing theme implementation:

- `app/src/App.css` contains most application styling, with dark styles as the base and `.theme-light` overrides.
- `app/src/features/issues/issues.css` styles issue UI and its `.theme-light` overrides.
- `app/src/features/map/wardLayers.ts` defines light/dark ward and zone MapLibre paint values.
- `app/src/features/issues/issueLayers.ts` defines issue cluster and category colors.
- `app/src/index.css` contains only basic root styling; there is not yet a shared semantic color-token system.

Keep the UI and map overlays coherent in both modes. Check surfaces, text, borders, controls, hover, selected, focus, disabled, warning, error, and status states affected by a change. CSS theme overrides do not automatically update MapLibre paint properties.

The documented visual direction is restrained teal and cool gray, but the current light-mode styles use green/olive accents while dark-mode styles use teal accents. Do not silently resolve this discrepancy with a broad palette change. For routine feature work, preserve the existing treatment, reuse existing values, and avoid introducing a new color family. If the task requires aligning the palettes, centralizing color tokens, or changing the visual direction, describe the discrepancy and get explicit user approval before making that wider change.

Keep issue-category marker colors semantically consistent unless the user approves changing them. Check that markers, labels, and outlines remain distinguishable in both modes.

For styling changes, report whether both light and dark modes were checked. Run relevant frontend lint, tests, and build checks when behavior or styling logic changes; do not claim visual verification unless both modes were actually inspected.
