# PhotoZone Static Site Checker

[Standalone checker](https://opensource.photozonegraphy.com/static-site-checker/) · [Website edition](https://photozonegraphy.com/tools/static-site-checker) · [MIT license](LICENSE)

![Example site audit with a filename mismatch expanded](preview.png)

## Check a build

1. Open your published folder, select files or drop in a ZIP from [Web Playground](../web-playground/). Opening a folder preserves nested paths. The example loads automatically and uses a fictional portfolio.
2. For same-site absolute links or a subfolder deployment, enter the public URL including its folder and click **Recheck files**. The default assumes deployment at the root of a placeholder origin. Enable extensionless links only if your host supports them.
3. Expand findings for paths, approximate source lines and repair suggestions. Filter issues by severity, check or keyword. **Pages** shows reachability from the home page. **Assets** lists non-HTML files by size with direct reference counts. **External URLs** are for manual review.
4. Reopen edited files to read the latest version. Recheck uses the files already in memory. CSV exports all issues with spreadsheet formula prefixes escaped. JSON includes the inventories and findings. The XML sitemap uses directory URLs for index pages and skips robots noindex or none pages and common 404 and 500 pages. Review your host's redirects and canonical URLs before publishing.
5. Clear files or close the tab. Upload your finished site and reviewed sitemap separately, for example with [PhotoZone Hosting](https://photozonegraphy.com/cloud#/hosting).

## Scope

- Supports up to 2,500 files and ZIP archives up to 64 MB. UTF-8 HTML and CSS are limited to 1.5 MB per file and 16 MB overall. The reader inventories other file types by name and size without unpacking their contents. Use trusted, unencrypted archives. ZIPs with one enclosing folder containing an index file are checked from that folder. Dependency folders, version control and common operating system metadata are skipped.
- Checks static HTML and common CSS references, IDs, anchors, filenames, titles, descriptions, document language, viewport settings and missing image alt attributes. Local paths are case-sensitive. The report is bounded to 50,000 references and 15,000 findings.
- External links are never fetched by the checker. Scripts, server rewrites, routes, complex CSS syntax, dynamically loaded files, rendering and actual HTTP responses need separate testing. This is a preflight aid, with no guarantee of accessibility, search ranking or successful deployment.
- Imported code is parsed as data. No project upload, persistence or account is required. The website edition includes shared site services such as analytics. Exported reports can contain page titles, internal paths and URLs with private query strings. Review before sharing.

## Development

Serve the repository root and open /static-site-checker/. The tool uses the parse5 parser in the [Web Playground editor bundle](../web-playground/vendor/editor.js) with [third-party notices](../web-playground/vendor/NOTICE.txt), shared [JSZip](../exif-photo-border/vendor/jszip/jszip.min.js) and [its license](../exif-photo-border/vendor/jszip/LICENSE.markdown), [studio CSS](../luminosity-masks/studio.css) and [fonts](../focus-stacking/assets/).

[engine.js](engine.js) exports audit and sitemap functions for reuse. Pass audit an array of objects with path, size and UTF-8 text for HTML and CSS, a parser exposing parse5's parse function and an optional object with base and clean. [files.js](files.js) imports browser files. [app.js](app.js) renders results with text nodes.

With Chrome and playwright-core available, run `node browser.cjs`. Set CHROME_CHANNEL to msedge for Edge. Set PO_SITE to the absolute path of the local website HTML to test both editions. PO_OUT optionally sets a screenshot directory. The suite intercepts requests locally and also checks a project created with Web Playground’s actual ZIP exporter.
