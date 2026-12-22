# Text Case Converter

[Standalone editor](https://opensource.photozonegraphy.com/text-case-converter/) · [Website](https://photozonegraphy.com/tools/text-case-converter) · [MIT license](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)

![Case conversion and local English review](preview.png)

## Edit a draft

Type, paste or open a UTF-8 TXT, Markdown or CSV file. Files are treated as plain text. Select a passage to convert or copy just that part. With no selection the action covers the entire draft. Download TXT saves the whole draft. A change can be undone with Ctrl or Command + Z. Redo with Shift + Ctrl or Command + Z. Find and replace uses literal text with optional case and whole-word matching.

- **Letter case** covers upper, lower, title, sentence, headline, swap, initial capitals and alternating letters. Use Case options to set the locale and protect common URL, email, handle and inline code patterns. Short capitals can preserve groups of two to six uppercase letters in title, sentence, headline and lowercase modes.
- **Names and code** turns each line into camelCase, PascalCase, snake_case, CONSTANT_CASE, kebab-case, dot.case or a URL slug. These operations intentionally change punctuation. Check identifiers and slugs before publishing.
- **Cleanup** fixes spaces, trims lines, removes blank or duplicate lines, joins, sorts or reverses lines, straightens punctuation and normalizes Unicode to NFC.
- **Review** uses a local US or UK English dictionary and explicit writing rules. Locate a suggestion, apply a correction or dismiss it. Ignore word lasts for the tab. Fix spacing applies matching spacing changes together. Review can be switched off.
- **Word choice** offers curated alternatives for common words and a frequency list. Selecting an alternative replaces a selected matching word. **Insights** includes unique words, sentences, paragraphs, UTF-8 bytes and estimated reading time at 220 words per minute.

Suggestions can be wrong, particularly for proper names, specialist terms and context-dependent grammar. The checker uses no generative model or external grammar service. It reviews the first 20,000 UTF-16 units with up to 400 rule matches and 15 distinct spelling flags per pass. The panel shows up to 35 suggestions for a filter. Spelling skips all-capital tokens, many identifiers and words over 22 characters. Words over 17 characters may be flagged without replacements. Case, headline and cleanup rules are heuristic. The editor accepts 100,000 UTF-16 units and files up to 400,000 bytes. Above 30,000 units, or without Intl.Segmenter, counts use code points and approximate boundaries.

## Run the editor

Serve the repository root over localhost or HTTPS and open `/text-case-converter/`. The site embeds [panel.html](panel.html) from the open-source origin and receives a numeric panel height. Publish that directory before changing the website route. The editor needs no build step. Keep the shared luminosity-masks stylesheet, focus-stacking Manrope font and shared branding folder available for the full layout. Opening files directly may block the worker and clipboard.

The editor requests static assets. The [worker](assets/js/spell-worker.js) loads nspell and the selected English dictionary on demand. Text, undo history and ignored words stay in browser memory. The website shell includes navigation and analytics outside the editing frame. There is no draft recovery after reload. Clipboard managers, extensions, browser features and saved files are outside the editor’s control.

## Existing JavaScript package

Install the [npm package](https://www.npmjs.com/package/@photozonegraphy/text-case-converter) with `npm install @photozonegraphy/text-case-converter`. Its dependency-free entry point remains [src/text-case-converter.js](src/text-case-converter.js).

```js
const converter = require('@photozonegraphy/text-case-converter')
converter.upper('hello world')     // HELLO WORLD
converter.lower('HELLO WORLD')     // hello world
converter.title('hello world')     // Hello World
converter.sentence('HELLO WORLD')  // Hello world
```

Load the same file as a classic script to use `PhotoZoneTextCase`. The four original methods retain their simple English-oriented behavior. The browser editor adds [editor utilities](src/editor.js), local writing rules and separate dictionary assets. The npm entry point does not include the browser interface or dictionaries.

## Tests

Run `node text-case-converter/tests/test.cjs` from the repository root. With Playwright Core and Chrome installed, run `node text-case-converter/browser.cjs`. Set `CHROME_CHANNEL=msedge` for Edge and set `PO_SITE` to the absolute website HTML path to include both editions. Browser tests intercept requests with local files and simulate clipboard access.
