# Bundled spelling resources

- [nspell 2.1.5](https://github.com/wooorm/nspell) and is-buffer 2.0.5 are bundled together in [nspell.js](assets/vendor/nspell.js). See the [nspell MIT license](assets/vendor/nspell-LICENSE.txt) and [is-buffer MIT license](assets/vendor/is-buffer-LICENSE.txt).
- [dictionary-en 4.0.0 and dictionary-en-gb 3.0.0](https://github.com/wooorm/dictionaries) contain English Hunspell dictionaries derived from SCOWL. See the full original [American](assets/vendor/dictionary-en-LICENSE.txt) and [British](assets/vendor/dictionary-en-gb-LICENSE.txt) notices. These data files retain their original terms.

The nspell CommonJS entry point was bundled and minified with esbuild 0.25.12 using the browser platform, IIFE output and global name nspell. Each dictionary JavaScript file wraps the original UTF-8 index.aff and index.dic strings as a JSON array assigned to self.PhotoZoneDictionary. The browser loads the selected dictionary in a local worker. The spell-checking assets are separate from the npm entry point.
