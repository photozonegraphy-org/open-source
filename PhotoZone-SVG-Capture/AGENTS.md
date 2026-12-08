# PhotoZone SVG Capture: agent instructions

Read `README.md` for features and API, and `AI-SETUP.md` for step-by-step setup tasks.

## Layout
- `src/` library source, numbered in load order. The only place to edit library code.
- `dist/` generated bundles (`svg-capture.js`, `svg-capture.mjs`). Never edit by hand.
- `extension/` Manifest V3 extension. `lib/svg-capture.js` inside it is generated. `manifest.json` is for Chrome and Edge, `manifest.firefox.json` for Firefox.
- `scripts/` build, pack and check scripts. `types/` TypeScript definitions. `test/` browser tests and fixture.

## Commands
- `npm run build` then `npm test` after every source change.
- `npm run pack:extension` builds the zips in `dist-extension/`.

## Rules
- Zero runtime dependencies. No network calls except fetching the page's own images and fonts. No analytics, remote code or uploads.
- Keep the public API in `types/index.d.ts` and the README in step with `src/90-api.js`.
- Keep versions equal in `package.json`, both manifests and `src/00-util.js`.
- Source files must stay valid UTF-8 without raw U+FFFE or U+FFFF, which Chrome rejects in extension scripts. Use escapes.
- UI text starts every sentence with a capital letter. Keep the interface plain and consistent with `extension/ui.css`.
- Update `CHANGELOG.md` and the docs when behaviour changes. State limits honestly.
- Verify capture changes in a real browser with the tests in `test/`. Do not publish to npm or stores, create releases or change production infrastructure without the maintainer.
