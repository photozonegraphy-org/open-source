# Changelog

## 1.0.0

First public release as a library, npm package and Chrome, Edge and Firefox extension.

- New capture engine. The page is copied with computed styles into one SVG, so gradients, transforms, filters, blend modes, clip paths, pseudo-elements, list markers, form controls, shadow DOM, same-origin iframes, canvas, inline SVG with sprites, scrolled containers and fixed or sticky elements are captured.
- Web fonts and images are embedded. Cross-origin files can be fetched by the extension after an optional permission.
- Export to SVG, PNG, JPG and WebP with scale up to 8×, exact width, quality, DPI metadata and maximum file size. Scale is lowered automatically at the browser canvas limit and reported.
- Presentation: padding, radius, shadow, browser frames, backdrops and fixed canvas sizes.
- Open or drop any SVG file to convert it.
- New studio interface, popup, settings page and built-in guide in the PhotoZone Cloud style.
- Keyboard shortcuts, element picker with parent selection, area selection.
- Privacy controls: masked form values, blank-out selector, exclude selector, hide fixed elements.
- Library with UMD, ES module and TypeScript types. Zero dependencies.
- Removed: the earlier hand-built vector walker, SVGO and opentype.js. Their output could not match the page reliably.
