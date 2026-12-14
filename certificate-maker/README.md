# PhotoZone Certificate Maker

[Open the standalone editor](https://opensource.photozonegraphy.com/certificate-maker/) · [Website edition](https://photozonegraphy.com/tools/certificate-maker)

Create certificates, awards and circular badges in the browser. Start with 532 editable layouts, 14 color themes, 564 vector elements and 470 Latin font families. This directory includes the editor, original geometry, templates, font files and notices.

The 500 additional templates combine 25 layout families with 20 occasions across print and social formats. The 500 new vector designs use 20 procedural families with 25 geometries each. Filter by size or collection and star favorites in local browser storage. At 150 dpi the Instagram square and portrait presets export at 1080 × 1080 and 1080 × 1350.

Use Ctrl/Cmd+K inside the editor for commands. Try “Add a round shape in the top right corner” or “Change the name to Alymo Laiba”. Separate edits with semicolons for a single undo step. Direct commands use English patterns. The optional embedding models rank candidate edits and symbols for review. They do not execute generated code.

## Design

- Choose a template or use Page → Blank page. Templates replace the current layout and keep the roster. Undo restores the previous design. Convert to badge uses a square medal layout and the active theme.
- Click a layer to edit its color, size, typography or crop. Drag to move and use the lower right handle to resize. Shift preserves proportions. Alt temporarily disables snapping. Use Layers for locked, small and overlapping objects. Arrow keys nudge, Shift increases the step. Ctrl/Cmd+D duplicates and Ctrl/Cmd+Z undoes changes when the canvas has focus.
- In Uploads, use PNG, JPEG or WebP files up to 25 MB and 32 MP. Working copies have at most 3200 pixels along the long edge. Uploaded images are stored as PNG. Object and portrait masks are optional local models. Check edges on a contrasting background before printing.
- Scroll over the page to zoom at the pointer. Drag with Space or the middle mouse button to pan. Choose Fit to recenter. Shift-click layers to select several, then drag, align or distribute them. Hold Shift while rotating for 15° steps. Drag a corner to resize. Hold Alt to resize from the center.
- The Assistant stores your current command, model choice and up to 20 submitted briefs in this browser for 24 hours. Use Clear commands on a shared device or download your history as JSON. Commands are separate from project files.
- In Assistant, describe an award in English and enclose the exact title in double quotes. For example, try: portrait, green, titled "Music Honors", issued by "North School", with QR. Your choice of MiniLM (90.4 MB), BGE Base Q8 (110.1 MB), Small FP32 (133.1 MB) or Large Q8 (337 MB) encodes the prompt and ranks layout, palette and award descriptions. The editor combines those decisions into editable layers. This is a constrained template designer. It does not generate new logos, artwork or arbitrary free-form pages.

## Batch and QR workflow

Paste names or import a UTF-8 CSV. Headers start with a letter and use letters, digits, underscores or hyphens. Headers become lowercase. Use 1–500 recipients. Apply the list before exporting.

```csv
name,course,date,team,code
Mina Patel,Photography,15 December 2026,Studio A,1234567890
"West, Ali",Lighting,16 December 2026,Studio B,1234567891
```

Use {{name}}, {{course}}, {{date}}, {{team}}, {{number}} and {{code}} in text layers. Codes are ten decimal digits. Missing IDs use Web Crypto with rejection sampling and a per-register uniqueness check. Supplied codes are validated. Matching names retain IDs in occurrence order when a list is reapplied. For duplicate names or repeated imports, supply the correct code column explicitly.

Enter an issuer URL such as `https://example.org/verify/{code}`. A trailing ten-digit example ID is converted to the placeholder. Place the QR on the page. Each output uses the same layout with the current row's link. A four-module white margin is included. Check for other layers covering the QR. Print and scan a sample at its final size.

Download the register and import it into a verification system you administer. There is no database write, global ID reservation, revocation or digital signing. PhotoZone's public verification route only recognizes records previously registered with PhotoZone. A link alone does not authenticate a document. Only issue certificates on behalf of authorized organizations.

## Files, print and privacy

- RGB and unprofiled DeviceCMYK PDFs use the physical page size. Supported Latin text is outlined and QR codes and ornaments are vector. Raster artwork retains alpha through soft masks. DeviceCMYK uses a mathematical black extraction, without a press ICC transform, output intent, crop marks or PDF/X certification. Confirm color conversion, bleed and trim requirements with the printer.
- SVG uses outlines plus embedded raster artwork. Unsupported characters can fall back to browser-rendered bitmap text. Inspect complex scripts and missing glyphs. PNG and JPEG include physical resolution metadata at 150, 300, 450 or 600 dpi. Raster exports are limited to 42 MP per page. Higher DPI cannot recover missing logo detail.
- All recipients produces one multipage PDF or a ZIP of individual SVG, JPEG or PNG files with the CSV register. Keep ZIP content below 250 MB. Split large sets if browser memory is limited. Save project downloads editable JSON containing personal data, verification settings and original uploaded artwork.
- The latest applied state is stored in IndexedDB with a rolling 24-hour expiry after each edit. The editor checks on startup and periodically while open. Closed browsers cannot run scheduled deletion. An expired draft is rejected and purged on the next check. Use Clear draft on a shared device. The draft is local, unencrypted and shared by tabs on the same origin. Browser settings, storage pressure or a second tab may overwrite or discard it.
- BGE weights download on request from Hugging Face and can remain in browser cache until removed. The standalone tool reads other models, fonts and dependencies from this repository. No third-party inference service is needed. Website services load in the website edition. Only Save to Cloud explicitly sends an export to your account. ZIPs, registers, projects and documents can include sensitive information.

## Local development

Run `node certificate-maker/bin/serve.mjs` from the repository root and open http://127.0.0.1:43829/. Use a recent browser supporting canvas, SVG, Web Crypto, IndexedDB and blob workers. AI requires WebAssembly SIMD. For a cross-origin deployment, serve fonts, JSON, JavaScript, WASM, vocabulary and model files with CORS access from the website. Retain the sibling qr-generator, csv-to-pdf, bg-remover and content-aware-fill vendor directories. The local server restricts sibling access to the files used by this tool.

Run `node certificate-maker/tests/data.cjs` for font, project, URL and batch checks. With Chrome, playwright-core and the local server available run `node certificate-maker/tests/browser.cjs` and `node certificate-maker/tests/controls.cjs`. Set CERT_SITE=1 to run the sibling website page with simulated site services. CERT_AI=1 additionally requests local model runs. CERT_PROOFS can point to an existing temporary directory for printable test files.

See [third-party notices](THIRD_PARTY_NOTICES.md).
