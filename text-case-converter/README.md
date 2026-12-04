# Text Case Converter

A dependency-free browser-based text utility by PhotoZone Graphy. Convert text to uppercase, lowercase, simple title case or sentence case. Text stays in the browser. The application makes no external requests.

## Run locally

From this directory run `python -m http.server 8000`, then visit http://localhost:8000. You can also open index.html directly; clipboard access may depend on browser security settings.

## npm Installation

The official PhotoZone Graphy Text Case Converter is available on npm.

```bash
npm install @photozonegraphy/text-case-converter
```

### Node.js Usage

```javascript
const converter = require('@photozonegraphy/text-case-converter');

converter.upper("hello world");    // HELLO WORLD
converter.lower("HELLO WORLD");    // hello world
converter.title("hello world");    // Hello World
converter.sentence("HELLO WORLD"); // Hello world
```

- [npm Package](https://www.npmjs.com/package/@photozonegraphy/text-case-converter)
- [Live Demo](https://opensource.photozonegraphy.com/text-case-converter/)
- [Source Code](https://github.com/photozonegraphy-org/open-source)

Zero dependencies. MIT licensed.

## Integrate into a website

Copy `src/text-case-converter.js` into your project and load it with a script tag:

```html
<script src="text-case-converter.js"></script>
<script>console.log(PhotoZoneTextCase.upper('hello'));</script>
```

The library also supports CommonJS: `const converter = require('./src/text-case-converter.js');`.

Methods: `upper(text)`, `lower(text)`, `title(text)`, `sentence(text)`. Title and sentence casing are intentionally simple and English-oriented, not grammar-aware.

## Tests

Run `node tests/test.cjs` with Node.js installed. No package installation is needed.

## License

Intended for inclusion under the parent repository's MIT license, subject to owner approval.
