# PhotoZone Web Playground

[Open the playground](https://opensource.photozonegraphy.com/web-playground/) · [Website edition](https://photozonegraphy.com/tools/web-playground) · [License](LICENSE)

![HTML editor and a responsive landscape portfolio preview](preview.png)

## Try it

Start with the interactive landscape portfolio, studio landing page, checklist or blank page. Edit source files in the browser and watch the result. Click **Next print** on the sample site or follow **About** to try its second page. No sign-in is required to edit or download files.

- Use **Files +** to create a root-level page, script or stylesheet. Add image files there, then click the image file name to insert a reference at the cursor. Add your own descriptive alt text to images.
- **Open files** replaces the project with a project JSON file or a selection of HTML, CSS, JavaScript and image files. If the only HTML file has a different name, it becomes index.html. Imported projects and restored drafts start paused. Review the source before pressing Run.
- Use **Live** for automatic refresh after 400 ms without edits. **Run** refreshes manually. The preview loses its runtime state after each refresh. **Stop** removes the preview and pauses Live. Toggle JavaScript for a markup-only check.
- Use Fit, Phone, Tablet, Laptop or Desktop to change the frame's CSS viewport. The display scales down when necessary. This checks layout, without emulating a specific device or its browser. Rotate swaps dimensions. Drag the divider, use its arrow keys, or double-click it to reset. Narrow screens stack the panes.
- **Console** displays a bounded list of logs, errors and resource warnings from the current preview. **Page checks** looks for missing titles, language and viewport metadata, missing image alt attributes, duplicate IDs and unresolved file references. These checks are partial.
- Ctrl or Command + Enter runs the preview. Ctrl or Command + S downloads an editable project when focus is in the workspace. Use Find for search and replace, or Format for the active source. Press Escape then Tab to leave the editor using the keyboard.

## File handling and hosting

The project format is JSON with version 1, a name, an auto-link flag and a map of file names to source text or image data URLs. Save project stores all files in this format. It is separate from your hosting ZIP. Opt-in draft storage keeps one project per origin in localStorage, with expiration checked on the next visit. Storage limits vary. Save a file before closing the tab.

Keep index.html at the root. Up to 40 flat files are supported. Use simple file names with letters, digits, underscores, periods or hyphens. The editor accepts HTML, CSS, JS, JPEG, PNG, GIF, WebP and AVIF. It limits source files to 250,000 characters each, project data to 16 million characters including encoded images and imports to 18 MB. For existing sites, use relative paths and link scripts and styles in each page. Auto-linking can add missing references to nonempty styles.css and script.js in both preview and ZIP. It is on for starters and off for raw imports.

**Download ZIP** packages original source and images, with auto-linking when enabled. It excludes preview instrumentation. Extract the ZIP, then serve the folder containing index.html through a static web server. With [PhotoZone Hosting](https://photozonegraphy.com/cloud#/hosting), upload your extracted files to Cloud together and select the folder containing index.html. [Cloud Codespace](https://photozonegraphy.com/cloud#/codespace) is a separate service. The playground never publishes or changes hosting settings.

## Preview boundaries

The editor parses markup using parse5 and builds a separate preview document. It resolves local stylesheet and script references, static images and common CSS url() paths. It does not provide a full virtual server. Dynamic file requests, relative module imports, nested folders, CSS imports, server languages and build systems are outside this preview. Test your exported site on its actual host.

The preview uses a [sandboxed iframe](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe) without same-origin access and an injected [Content Security Policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy). The editor checks the active frame and run identifier before displaying messages as text. HTTPS resources require a separate opt-in that resets on project replacement. Preview network controls are not an offline guarantee. Do not run untrusted code. A script can freeze the tab or make unwanted requests. The exported site runs without the playground's restrictions. Never include secrets or publish unreviewed imports.

Page resources are served by PhotoZone. The website edition also includes shared navigation and analytics. The editor does not submit project files to a build service. Optional HTTPS resources and any code you run can contact third parties.

## Development

Serve the open-source repository root on localhost. Open /web-playground/. Keep [shared styles](../luminosity-masks/studio.css), [font assets](../focus-stacking/assets/) and [JSZip](../exif-photo-border/vendor/jszip/jszip.min.js) at their repository paths. No install is required for the prebuilt interface.

To regenerate the editor and formatter, enter [build](build/), run `npm ci`, then `node build.cjs`. The [build script](build/build.cjs) generates the editor bundle, lazy formatter bundle and [third-party notices](vendor/NOTICE.txt). Dependencies include CodeMirror 6, parse5 and Prettier. The original playground code is [MIT licensed](LICENSE). Shared JSZip keeps [its license](../exif-photo-border/vendor/jszip/LICENSE.markdown).

Run `node engine.test.cjs` for project validation. With playwright-core and Chrome installed, run `node browser.cjs` to test the editor, previews, resource policy, project restore, image imports, ZIP contents and the exported site running on an independent test origin. One runtime error and blocked resource messages are deliberate test fixtures. Set CHROME_CHANNEL to msedge to test Edge. Set PO_SITE to the local website HTML file for both editions. PO_OUT optionally identifies a screenshot directory.
