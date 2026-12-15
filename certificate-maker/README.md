# PhotoZone Certificate Maker

[Open the standalone editor](https://opensource.photozonegraphy.com/certificate-maker/) · [Website edition](https://photozonegraphy.com/tools/certificate-maker)
[![Listed on Open Source Alternative](https://opensourcealternative.dev/badges/listed.svg)](https://opensourcealternative.dev/)

Create certificates, awards and circular badges in the browser. Start with 432,532 editable layouts, 26 color themes, 249,585 vector elements and 1,470 Latin font families. This directory includes the editor, original geometry, templates, font files and notices.

The collection includes 32 starting layouts, 500 earlier variants and two more collections of 5,000 variants each, combining 25 families with 20 subjects and 10 award editions per collection, plus 50,000 variations of 25 families across 100 subjects and 20 awards. Another 50,000 designs pair 25 frame styles with 100 new topics and 20 distinctions. A further 72,000 combinations use 30 frame families, 120 topics and 20 distinctions. The newest 250,000 combinations pair 50 styles with 200 topics and 25 award types. These styles use ten compositions with five frame finishes. The variants share layout systems. The artwork library includes 64 core symbols, 150,500 procedural vectors, 21 brand elements and 99,000 science and geometry variants. Filter by size or collection and star favorites in local browser storage. At 150 dpi the Instagram square and portrait presets export at 1080 × 1080 and 1080 × 1350.

Use Ctrl/Cmd+K inside the editor for commands. Try “Add a round shape in the top right corner” or “Change the name to Alymo Laiba”. Separate edits with semicolons for a single undo step. Direct commands use English patterns. The optional embedding models rank candidate edits and symbols for review. They do not execute generated code.

## Design

- Choose a template or use Page → Blank page. Templates replace the current layout and keep the roster. Undo restores the previous design. Convert to badge uses a square medal layout and the active theme.
- Click a layer to edit its color, size, typography or crop. Drag to move and use the lower right handle to resize. Shift preserves proportions. Alt temporarily disables snapping. Use Layers for locked, small and overlapping objects. Arrow keys nudge, Shift increases the step. Ctrl/Cmd+D duplicates and Ctrl/Cmd+Z undoes changes when the canvas has focus.
- In Uploads, use SVG, PNG, JPEG, WebP, AVIF, GIF or BMP files up to 25 MB and 32 MP. Working copies have at most 3200 pixels along the long edge. Uploaded images are stored as PNG. Object and portrait masks are optional local models. Check edges on a contrasting background before printing.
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

Enter an issuer URL such as `https://example.org/verify/{code}`. A trailing ten-digit example ID is converted to the placeholder. Place the QR on the page. Each output uses the same layout with the current row's link. A four-module clear margin is included. Check for other layers covering the QR. Print and scan a sample at its final size.

Download the register and import it into a verification system you administer. There is no database write, global ID reservation, revocation or digital signing. PhotoZone's public verification route only recognizes records previously registered with PhotoZone. A link alone does not authenticate a document. Only issue certificates on behalf of authorized organizations.

## Files, print and privacy

- RGB and unprofiled DeviceCMYK PDFs use the physical page size. Supported Latin text is outlined and QR codes and ornaments are vector. Raster artwork retains alpha through soft masks. DeviceCMYK uses a mathematical black extraction, without a press ICC transform, output intent, crop marks or PDF/X certification. Confirm color conversion, bleed and trim requirements with the printer.
- SVG uses outlines plus embedded raster artwork. Unsupported characters can fall back to browser-rendered bitmap text. Inspect complex scripts and missing glyphs. PNG and JPEG include physical resolution metadata at 150, 300, 450 or 600 dpi. Raster exports are limited to 42 MP per page. Higher DPI cannot recover missing logo detail.
- All recipients produces one multipage PDF or a ZIP of individual SVG, JPEG or PNG files with the CSV register. Keep ZIP content below 250 MB. Split large sets if browser memory is limited. Save project downloads editable JSON containing personal data, verification settings and original uploaded artwork.
- The latest applied state is stored in IndexedDB with a rolling 24-hour expiry after each edit. The editor checks on startup and periodically while open. Closed browsers cannot run scheduled deletion. An expired draft is rejected and purged on the next check. Use Clear draft on a shared device. The draft is local, unencrypted and shared by tabs on the same origin. Browser settings, storage pressure or a second tab may overwrite or discard it.
- Whisper, Qwen and BGE weights download on request from Hugging Face and can remain in browser cache until removed. The standalone tool reads other models, fonts and dependencies from this repository. No third-party inference service is needed. Website services load in the website edition. Only Save to Cloud explicitly sends an export to your account. ZIPs, registers, projects and documents can include sensitive information.

## Local development

Run `node certificate-maker/bin/serve.mjs` from the repository root and open http://127.0.0.1:43829/. Use a recent browser supporting canvas, SVG, Web Crypto, IndexedDB and blob workers. AI requires WebAssembly SIMD. For a cross-origin deployment, serve fonts, JSON, JavaScript, WASM, vocabulary and model files with CORS access from the website. Retain the sibling qr-generator, csv-to-pdf, bg-remover and content-aware-fill vendor directories. The local server restricts sibling access to the files used by this tool.

Run `node certificate-maker/tests/data.cjs` for font, project, URL and batch checks. With Chrome, playwright-core and the local server available run `node certificate-maker/tests/browser.cjs` and `node certificate-maker/tests/controls.cjs`. Set CERT_SITE=1 to run the sibling website page with simulated site services. CERT_AI=1 additionally requests local model runs. CERT_PROOFS can point to an existing temporary directory for printable test files.

See [third-party notices](THIRD_PARTY_NOTICES.md).


- 432,532 editable certificate templates with typo-tolerant topic, format and color search
- 249,585 vector elements and 1,470 locally hosted font families
- A4, Letter, square, Instagram and custom dimensions
- Optional on-device neural recommendations and command editing
- Drag-and-drop layers, multi-select, photo masks, background removal and vector effects
- CSV and name list merge with per-recipient QR links and uploaded logos
- RGB and DeviceCMYK PDF, SVG, PNG, JPEG and ZIP export
- 24-hour local drafts, command history and editable project files

How do I find a specific certificate design?
Search Templates for “red photography certificate of appreciation”, “navy diploma” or “Instagram square”. Results use award wording, subject, colors and format. The search tolerates common misspellings. The editor sidebar shows up to 60 templates per page. Choose one to see four similar layouts, or star designs for your next session. Choosing a template replaces the current design and keeps your recipient list.
Can I add my own logo to a QR code?
Select the QR layer, choose Upload QR logo and use an SVG, PNG, JPEG, WebP, AVIF, GIF or BMP image. Adjust the logo from 8% to 18% of the code width. Logo mode uses high error correction and an optional white backing. A small printed code, long address or large logo can still fail to scan. Test each exported link on a phone at the intended print size.
How do AI suggestions work?
Suggest element with AI ranks artwork using a local neural model. Pick an element to add it to the page and see similar symbols. Previous suggestion sets remain in the Assistant for up to 24 hours in this browser, subject to available storage. Clear commands removes them. Plan custom edits uses a separate browser language model on supported devices. Review suggested commands before applying. Model support varies by browser and hardware.
How do I arrange layers and prepare a print file?
Drag on the canvas to position artwork. In Layers, drag a row upward to bring it forward, or downward to send it back. Use Shift-click to align a group. Add vector effects such as Relief, Halo or Misprint, or adjust the crop and color of an uploaded photo. Use PDF for printing, SVG for vector artwork, and PNG or JPEG for sharing. Batch exports use your recipient list and preserve each person's verification link.


Can I describe changes in my own words?
In Assistant, choose Preview changes to check direct commands and spelling corrections. Plan with Qwen is an optional English text generator for desktop. It downloads about 542 MB including the runtime, runs in your browser and can take several minutes. If there is too little cache space the next session may download it again. Review the proposed wording and placements before applying. Unsupported actions can fail, and AI can misinterpret details. Quote exact names and titles. Undo reverses the applied set.

How do I search by meaning or narrow the results?
Open Templates and use AI search & filters. Choose a color theme, format and occasion, or use Search with AI to rank designs by related subjects and wording. Try “red photography certificate of appreciation” or “mentoring award”. The selected model downloads on request. Standard search and favorites work without a model. Use Go to page below the results or browse up to 60 designs at a time.

Which keyboard and accessibility controls are available?
Open View for higher contrast, larger controls, reduced motion and a plain canvas. Both galleries support larger previews. Focus a layer and press the arrow keys to nudge it. Use [ or ] to change its stacking order and hold Shift to send it to the back or bring it to the front. Press Ctrl or Command with K in the editor to focus the command bar.


## Studio controls

- Multiple designs in a project and CSV batch automation
- Optional password-protected PDF export
- PDF and SVG design import with editable text recovery
- Object context menus, persistent groups, locking, cropping and keyboard shortcuts
- 13,470 font faces in 1,470 families with weight and italic choices
- Continuous local English voice commands with Whisper Tiny or Base and adjustable silence detection
- Floating PhotoZone AI with configurable tips and 6,085,760 command recipes

Can I edit an existing PDF or SVG certificate?
Choose Import design for an original or licensed PDF or SVG. The editor can recover selectable horizontal PDF text and simple SVG text, rectangles and circles. It substitutes fonts and keeps complex artwork on a locked background. Review spacing, colors and layer order. Outlined letters and scans can remain part of the artwork. Under Pages, choose Keep design as one background if matching the source matters more than editing individual text. AI · match recipient text can suggest which text to turn into a merge field.


How do I crop, group and lock items?
Right-click the canvas or press Shift+F10. Choose Crop image to drag a photo within its frame, or use Crop element to trim vector edges. Drag a box around layers or Shift-click them, then choose Group. In Select mode you can start a box over an object or in the margin. Drag across text or a line to include it. Frames are hollow. In Layers choose fully inside to require enclosure. Alt-click cycles through overlaps. The plus and minus buttons in Layers adjust a selection, including heading, name, lines and borders. Right-click outside the canvas for workspace commands. Use Ctrl or Command with G to group, and add Shift to ungroup. Lock protects the object from accidental edits. Right-click a locked item to unlock it. The interaction selector switches between Edit, Select, Pan and View only. View only is a local editing preference, not access control.


Can I design several pages and password-protect a PDF?
Pages holds up to 24 designs per project. Share a recipient list across pages or use different lists. In Export, select PDF or CMYK PDF, choose whether to include every page and set an optional PDF open password last. This produces an encrypted PDF. The password is not saved with the draft. Keep it safe. Other file formats and project files stay unencrypted. The maximum is 500 output pages per PDF.


Can I use English voice commands without uploading audio?
Choose Whisper Tiny or Base under View, select Speak and allow microphone access. Pause for 3–4 seconds after each command. Recognition runs in the browser while the microphone keeps listening. Validated edits apply by default. Turn off automatic application to review them first. Commands that remove content need review. Select Stop listening, press Escape or hide the tab to stop capture. The first session downloads the selected model and runtime. English recognition can make mistakes. Use Undo to reverse an edit.


How can I personalize certificates in bulk?
Upload a CSV with recipient details, add merge fields and generate a unique QR link for each person. Search 6,085,760 command recipes in Assistant, customize them and check a command across all project pages before applying. Text controls include a searchable font list with 13,470 faces from 1,470 families, bold, italic, underline, strikethrough, highlighting, tracking and a point-based height limit. Text automatically shrinks to fit its box.


## Template gallery and signature tools

[Browse certificate templates](https://opensource.photozonegraphy.com/certificate-maker/templates.html) · [Website gallery](https://photozonegraphy.com/tools/certificate-templates)

The full gallery shows up to 200 templates per page. Search by topic and combine filters for theme, award type, size and orientation. Open a preview for dimensions, colors and 40 similar designs. Customize opens the editor and adds a page to an existing draft. The compact editor panel still shows 60 results at a time.

Open Signatures to draw with a mouse or pen, type a name or upload a scan. Set the ink color, paper threshold and stroke strength, then choose Remove paper & enhance. For complex backgrounds, try optional on-device AI isolation and check fine strokes before export. Use only authorized signatures. A signature image does not provide digital identity verification.

QR backgrounds are transparent by default. Choose a solid fill for a dark or busy page. Adjust module colors, finder squares, gradient direction, rounding, logo plate and clear margin. Scan each final design at print size.

## Scaling, artwork and voice input

Drag a corner to resize one layer or a group proportionally. Hold Alt to scale around the center. On a single non-QR layer, drag a side or hold Shift at a corner to stretch. For precise changes use Scale selection or enter a group width in millimeters. Try “replace it with a rectangle” on a shape or “scale group to 75%” on a selection.

Watch the microphone meter while speaking. If it stays empty, open View, then PhotoZone AI settings. Choose the input device, try Sensitive or unprocessed input, and select Speak again. The English models can miss words or accents. Turn off automatic application to review changes first.

These are editable layout variations and command combinations. The 13,470 font faces include intermediate weights from 1,470 source families. Search for a family, weight or style. Choose Borders or Social & logos in Elements to add frames and marks. Brand names and marks remain the property of their owners. Use them only where authorized.

The command library combines 5,760 color, shape and position choices with 80,000 combinations that include a width, 400,000 typography combinations, 600,000 artwork combinations and 5,000,000 science placement combinations. Typography combines eight text targets, ten colors, 100 featured font families, ten point sizes and five styles. Artwork combines 120,000 numbered elements with five colors. Search a category and choose a recipe to edit its wording. These counts describe parameter combinations. Direct editing also accepts other values and compound instructions. Selection commands also support relative scaling, rotation, opacity, duplication and movement. In the full gallery use the left and right arrows to compare designs. Click the preview to enlarge or click the backdrop to close.

## Targeting layers by command

Try “select heading and main text and borders then group selection”, “make all text except name navy”, “move heading down 3 mm”, “style heading in navy with Cinzel at 32 pt bold”, “insert gold Gilded border 0007” or “remove the QR”. If several QR codes match, select one first or specify “remove all QR codes”. To preserve literal wording, put it in double quotes. To rewrite only the copy, try “remove all the texts and make the certificate read Certificate of Participation, issued by North Hall”. This clears editable text layers, including merge fields, while preserving the recipient list and artwork. Preview changes before applying. Undo restores a compound edit in one step.

Layer targeting uses merge fields, role tags and layout cues. For imported artwork or unusual layouts, use the layer number or select an object directly. A command that cannot resolve the requested layers stops the transaction. The optional local models assist with requests and transcription. Direct commands use local rules and support a limited editing vocabulary.

Run `node certificate-maker/tests/intents.cjs` with the server on CERT_PORT (default 43829 for this test). Set CERT_FULL=1 to execute all one million additional recipes. Run tests/recipes.cjs for the 85,760 placement combinations.

## Voice and page review

What does the floating layout review check?

After six seconds of inactivity, PhotoZone AI measures the current page. It checks slight tilts on lines and logos, overlaps involving text or QR codes, clipping at print edges, alignment and missing recipient names in batches. It describes the distance or angle it found. Select the layer, apply an available fix or dismiss the suggestion. Corrections are optional and undoable. Transparent space in image boxes and intentional overlaps can affect the measurements. You can turn off automatic reviews under View.




How do I add a geometric figure or a science symbol?

In Elements, open Geometry, science & signs. Search for a name, paste π or use a command such as “add a right triangle” or “add water bottom left”. The science collection offers 1,000 symbols and diagrams, each with a plain version and 98 border treatments. Change the border in the properties panel. Choose Science in the command library to set a color, size and position. “Open space” looks for a place with minimal overlap.




How can I set the certificate title and issuer by voice?

Say “Make the certificate a certificate of appreciation by North Hall” to place the award and issuer in separate text layers. Pause for the silence interval between commands. The voice detector filters steady noise, brief clicks and sound captions. In a noisy room, check the input meter, then choose the right microphone and sensitivity in View. Review names and wording before exporting.

The five million Science recipes combine 1,000 designs with ten colors, ten treatments, five widths and ten placements. Each placement is calculated for the current page. The full Elements collection has more border choices. Formulas are editable as vector graphics.

## Verification

Use Node to run tests/assistant.cjs and tests/review.cjs. CERT_FULL=1 checks all five million additional parameter combinations. tests/speech.cjs uses two local speech samples from VOICE_ONE and VOICE_TWO. Use WAV recordings of “Add a blue circle at the top right” and “Add a red triangle at the bottom left”. Set VOICE_MODEL to tiny or base. The test supplies a synthetic microphone stream in Chrome. Run the browser tests against the local server with CERT_PORT set to its port. Rebuild src/science.js with node bin/science.cjs using Node and Python 3.13. The script takes outlines from the included Libertinus Math font and names from the Unicode database.
