# Branding and layout

Edit `config.js` at the top of the tool directory. One configuration applies to every layout.

| Layout value | Arrangement | Typical use |
| --- | --- | --- |
| `workbench` | Vertical page list, central proof, settings on the right | Editing a mixed batch |
| `filmstrip` | Wide proof with a horizontal page rail below it and a settings column | Working on one page at a time |
| `compact` | Short proof beside the page list, with adjustment groups arranged below | Small batches and shorter displays |

Set `layout: "filmstrip"` to make Filmstrip the default. Visitors can change the arrangement with the **Layout** menu while keeping their pages and edits. Narrow screens stack the workspace sections. Refreshing restores the configured default.

## Name and logo

1. Copy your logo into `assets/`. For example, save it as `assets/upload-your-logo-here.png`. A square PNG with a transparent background works well at the 32-pixel display size.
2. Set the following entries in the existing configuration object. Keep the other entries.

   ```js
   name: "Maple Print Room",
   logo: "assets/upload-your-logo-here.png",
   layout: "filmstrip",
   accent: "#24566b",
   exportName: "print-pages",
   ```

3. Refresh the hosted page. The name appears in the header and tab title. Leaving `logo` empty uses the built-in page mark. The mark also stays visible if the image cannot load.

The default logo is a text symbol drawn by the browser. There is no placeholder image to delete. Use a relative path and match the filename’s capitalization. Keep credits and license notices when changing the visible brand.

## Defaults

- `accent` sets the main button and selection color. Pick a dark tone with readable white button text.
- `imageFormat` accepts `image/jpeg`, `image/png` or `image/webp`. `quality` accepts whole numbers from 1 to 100. PNG uses lossless encoding.
- `pdfDpi` accepts 72, 144, 216 or 300. Higher resolutions increase memory use.
- `maxPixels`, `maxItems` and `maxBatchBytes` set processing budgets. Increase limits only after device testing.
- `exportName` supplies the initial download name. Visitors can edit it before exporting.
- Edit `assets/studio.css` to change typography, spacing, borders and layout breakpoints. Layout-specific selectors use the `data-layout` attribute on the root element.
- Edit `index.html` for static button labels or explanatory text. Dynamic progress messages live in `src/app.js`.

## Optional project signature

The configurable header and the project signature below the tool can be edited independently. To remove the footer, delete its marked HTML block and its attribution.css link from index.html. For shared colors, logo and reuse instructions, see the [signature guide](../../shared/branding/README.md).
