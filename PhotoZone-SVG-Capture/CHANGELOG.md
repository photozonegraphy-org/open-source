# Changelog

## 1.0.1

- Fixed: fixed-position elements such as modals, headers and chat buttons were pushed out of view when the page was scrolled. They now appear exactly where they were on screen.
- Fixed: sticky headers were captured at their un-stuck position.
- Fixed: same-origin iframes were captured blank.
- Fixed: shadow DOM slots showed their fallback text instead of the slotted content.
- Fixed: scrolled boxes showed scrollbars in the capture.
- Text that sits on one line in the page now stays on one line in the SVG, even if another machine measures a glyph slightly wider.
- The font notice no longer warns about fallback fonts that come after an embedded web font.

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
