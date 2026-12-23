(() => {
  "use strict";

  const root = document.getElementById("tool-directory");
  if (!root) return;
  const ink = "#172f46",
    muted = "#526679",
    line = "#cfdbe2",
    white = "#fff",
    teal = "#00795f",
    blue = "#265ed4",
    red = "#c73343",
    gold = "#fdb44b";
  const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");
  // Reuse the same 240 by 140 illustrations for thumbnails and editing stages.
  const gradient = (id, a, b) =>
    `<linearGradient id="pt-${id}" x2="0%" y2="100%"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
  root.insertAdjacentHTML(
    "beforeend",
    `<svg aria-hidden="true" width="0" height="0" style="position:absolute;overflow:hidden"><defs>
${gradient("day", "#4b8db9", "#fae7cc") + gradient("dusk", "#dc6673", "#ffd479") + gradient("dark", "#102040", "#49549b")}
<radialGradient id="pt-hot"><stop stop-color="#fff583"/><stop offset=".27" stop-color="#ff932a"/><stop offset=".56" stop-color="#ef315a"/><stop offset="1" stop-color="#5b22da" stop-opacity="0"/></radialGradient>
<pattern id="pt-alpha" patternUnits="userSpaceOnUse" width="16" height="16"><rect width="16" height="16" fill="white"/><path d="M0 0h8v8H0zM8 8h8v8H8z" fill="#e4e9ed"/></pattern>
<g id="pt-sky"><path fill="url(#pt-day)" d="M0 0h240v140H0z"/>
<circle cx="173" cy="37" r="21" fill="#fff3ce"/>
<path d="M0 64 31 39 70 64 97 45 162 81 206 46 240 62V140H0" fill="#708fa6"/></g>
<g id="pt-ridge">
<path fill="#375476" d="M0 109 58 56 72 62 109 15 161 78 175 69 240 114V140H0"/>
<path fill="#eff8fd" d="M72 62 109 15 161 78 116 43 126 61 98 43 94 53 87 50Z"/>
<path fill="#183c54" d="M0 85 69 99 149 123 240 74V140H0Z"/></g>
<g id="pt-fir"><path fill="#10293b" d="M0 0-8 17H-4L-13 30H-7L-17 48H17L7 30H13L4 17H8Z"/></g>
<g id="pt-trees">${repeat(14, (i) => {
      const scale = 1.4 - (i % 7) * 0.16 + 0.2 * Math.cos(i);
      return `<use href="#pt-fir" transform="translate(${i < 7 ? i * 12 : 240 - (i - 7) * 13} ${140 - scale * 48}) scale(${scale})"/>`;
    })}</g>
<g id="pt-alps"><use href="#pt-sky"/><use href="#pt-ridge"/><use href="#pt-trees"/></g>
<g id="pt-bay">
<path fill="url(#pt-dusk)" d="M0 0h240v140H0z"/><circle cx="77" cy="61" r="31" fill="#fff1ae"/>
<path fill="#98607a" d="M0 65 38 61 75 85 132 78 171 54 240 41V91H0Z"/>
<path fill="#177784" d="M0 84h240v56H0z"/>
<path fill="none" stroke="#fbd694" stroke-width="2" d="M40 87h74m-58 8h40m-47 8h39m-25 8h15m-12 8h9"/>
<path fill="#13374c" d="M0 140 57 123 116 127 154 95 197 84 240 67V140Z"/>
<path fill="#fff7dd" d="m170 39-6 55 30-6-6-49Z"/>
<path fill="#ba3c3e" d="m168 54 22-2 1 15-25 1ZM162 32l17-14 17 14v10h-34Z"/>
<path stroke="#123247" stroke-width="3" d="M179 79v11M179 32v8"/>
<path fill="none" stroke="#672d36" stroke-width="2" d="m32 30 8 5 8-5m53-11 8 5 8-5m15 16 5 3 5-3"/>
</g>
<g id="pt-dunes"><path fill="#89cacc" d="M0 0h240v140H0z"/><circle cx="178" cy="49" r="30" fill="#ffe7a5"/>
<path d="M0 79Q43 37 101 68T240 51V140H0" fill="#efaa68"/>
<path d="M0 107Q74 104 134 72T240 89V140H0" fill="#c9513c"/>
<path d="M0 76Q53 77 133 107T240 98V140H0" fill="#772e40"/>
<path d="M0 139Q78 130 143 110T240 94V140H0" fill="#253f4d"/></g>
<g id="pt-person">
<path fill="#211e34" d="M84 101Q66 86 77 53C76 0 158-6 161 46Q177 78 155 105Z"/>
<path fill="#eb996c" d="M108 74h24l4 25 18 7-34 25-34-25 18-7Z"/>
<path fill="#b76650" d="M108 77h24l1 8q-19 18-26 0"/>
<path fill="#ffc18d" d="M91 47Q119 43 133 24Q139 41 149 45C154 96 88 108 91 47"/>
<g fill="none" stroke="#382437" stroke-linecap="round" stroke-width="2"><path d="M99 51q5-3 10 0m20 0q5-3 10 0M119 55l-2 9h4m-8 6q7 6 14 0"/></g>
<circle cx="105" cy="56" r="2"/><circle cx="134" cy="56" r="2"/>
<path fill="#175a65" d="M53 140Q56 106 102 98L120 116 138 98Q181 105 187 140"/>
<path d="m102 94 18 22-15 8-11-23zm36 0-18 22 15 8 11-23z" fill="#fff3d9"/>
</g></defs></svg>`,
  );

  // Only the marked steps use models in the real editor. The directory draws local SVGs.
  const stories = {
    "bg-remover": ["*Subject cutout", "*Find the subject", "*Clear the background", "Choose a new color"],
    "bg-blur": ["*Portrait isolation", "*Separate the subject", "Soften the background", "Fine-tune the blur"],
    "content-aware-fill": [
      "*Object removal",
      "Brush over the object",
      "*Rebuild the missing area",
      "Inspect the repair",
    ],
    "mesh-warping": ["Drag a control point", "Select the center point", "Bend the stripes", "Refine the curve"],
    "photo-print-studio": ["Choose a photo", "Set print resolution", "Arrange copies", "Tile a poster"],
    "sensor-dust-remover": ["Scan the sky", "Check each mark", "Heal dust spots", "Review the result"],
    "timelapse-deflicker": ["Open sequence", "Measure flicker", "Smooth exposure", "Export video"],
    "star-trails-cleaner": ["Scan night sky", "Mark the streak", "Repair aircraft trail", "Compare clean sky"],
    "astro-star-reduction": ["Find the stars", "Review the mask", "Reduce star size", "Compare sky detail"],
    "slit-scan-studio": ["Choose a burst", "Position the slit", "Scan through time", "Save the still"],
    "panorama-reframe": ["Open a panorama", "Choose a view", "Reframe", "Save the still"],
    "starburst-filter": ["Find highlights", "Choose the rays", "Rotate the filter", "Save the overlay"],
    "stereo-photo-studio": ["Open two views", "Match the subject", "Align the pair", "Save in 3D"],
    "photo-mosaic": ["Open a photo", "Add tile photos", "Match colors", "Save mosaic"],
    "reflection-studio": ["Open photo", "Place line", "Shape ripples", "Export loop"],
    "low-poly-studio": ["Open photo", "Build mesh", "Edit points", "Export SVG"],
    "halftone-studio": ["Open photo", "Set screen", "Separate inks", "Export plates"],
    "double-exposure": ["Open portrait", "Add landscape", "Blend exposures", "Save photo"],
    "depth-of-field": ["Choose lens", "Set aperture", "Check focus", "Save settings"],
    "nd-filter-calculator": ["Meter shot", "Add filter", "Calculate", "Time shot"],
    "camera-clock-sync": ["Add cameras", "Match shots", "Align clocks", "Save copies"],
    "shot-list-planner": ["Pick a shoot", "Plan shots", "Check off", "Print list"],
    "selective-color": ["Sample hue", "Shift color", "Compare", "Export"],
    "photo-workbench": ["Crop photo", "Resize", "Edit colors", "Compress"],
    "before-after-slider": ["Add photos", "Align", "Slide", "Export"],
    "social-image-resizer": ["Drop photo", "Frame subject", "Resize all", "Download ZIP"],
    "photo-collage-maker": ["Add photos", "Find layout", "Adjust crop", "Save collage"],
    "photo-to-gif": ["Add photos", "Set timing", "Play loop", "Save GIF"],
    "gallery-wall-planner": ["Choose wall", "Set scale", "Arrange prints", "Save mockup"],
    "ai-depth-type": ["Open photo", "AI depth", "Move text", "Save poster"],
    "ai-shadow-studio": ["Open photo", "AI cutout", "Cast shadow", "Save layers"],
    "ai-pop-out": ["Open photo", "Isolate subject", "Tilt frame", "Save layers"],
    "ai-sticker-maker": ["Open photo", "AI cutout", "Add outline", "Print sheet"],
    "static-site-checker": ["Open ZIP", "Check paths", "Review links", "Export sitemap"],
    "mail-server": ["Choose a host", "Check DNS", "Start Mox", "Verify mail"],
    "dmarc-analyzer": ["Open XML", "Read senders", "Review alignment", "Export results"],
    "email-signature-maker": ["Add details", "Choose layout", "Style logo", "Copy signature"],
    "eml-viewer": ["Open EML", "Read mail", "View headers", "Save files"],
    "calendar-event-maker": ["Choose date", "Compare times", "Repeat", "Save ICS"],
    "contact-converter": ["Open CSV", "Map fields", "Merge contacts", "Save VCF"],
    "label-maker": ["Choose data", "Design labels", "Skip used slots", "Save PDF"],
    "invoice-maker": ["Enter client", "Add services", "Check totals", "Save PDF"],
    "time-tracker": ["Start timer", "Log work", "Review hours", "Draft invoice"],
    "password-generator": ["Pick a format", "Adjust rules", "Generate", "Copy and clear"],
    "link-checker": ["Paste a link", "Read host", "Compare", "Review warnings"],
    "email-header-analyzer": ["Open email", "Compare domains", "Read results", "Trace delivery"],
    "teleprompter": ["Load script", "Set the pace", "Start reading", "Jump to a cue"],
    "audio-joiner": ["Add clips", "Arrange", "Crossfade", "Export WAV"],
    "audio-trimmer": ["Open audio", "Mark a take", "Shorten pauses", "Export WAV"],
    "local-ai-server": ["Choose a model", "Start server", "Issue a key", "Test chat"],
    "prompt-lab": ["Write prompts", "Add cases", "Check replies", "Compare results"],
    "web-playground": ["Write HTML", "Style with CSS", "Test live", "Download ZIP"],
    "ai-transcriber": ["Open audio", "Run Whisper", "Edit transcript", "Save subtitles"],
    "local-ai-chat": ["Choose model", "Ask locally", "Read a reply", "Save chat"],
    "subtitle-studio": ["Open video", "Time captions", "Style text", "Export video"],
    "video-reframe": ["Open clip", "Set a vertical crop", "Move with keyframes", "Save video"],
    "cinemagraph-maker": ["Open video", "Freeze a frame", "Paint motion", "Export loop"],
    "video-long-exposure": ["Open a clip", "Choose a range", "Blend trails", "Save a still"],
    "frame-extractor": ["Open video", "Step by frame", "Compare detail", "Save PNG"],
    "cut-atlas": ["Open video", "Detect cuts", "Mark selects", "Export shots"],
    "paint-by-numbers": ["Open photo", "Trace shapes", "Fill colors", "Print kit"],
    "string-art": ["Crop photo", "Place pins", "Wind thread", "Save pattern"],
    "name-mosaic": ["Open photo", "Enter name", "Zoom in", "Save SVG"],
    "ai-photo-relight": ["Open photo", "Estimate depth", "Move light", "Save photo"],
    "photo-proof-gallery": ["Add photos", "Watermark", "Pick favorites", "Get shortlist"],
    "photo-carousel-splitter": ["Open photo", "Choose cuts", "Swipe slides", "Save tiles"],
    "photo-backup-verifier": ["Pick folders", "Check files", "Find changes", "Save report"],
    "white-balance": ["Open photo", "Pick gray", "Fix cast", "Sync shoot"],
    "black-and-white": ["Open photo", "Mix channels", "Dodge & burn", "Save prints"],
    "batch-photo-renamer": ["Add files", "Pair RAW", "Apply pattern", "Save copies"],
    "multi-size-photo-exporter": ["Add photo", "Set focus", "Frame sizes", "Save ZIP"],
    "client-select-matcher": ["Client picks", "Find originals", "Pair XMP", "Save ZIP"],
    "face-plate-blur": ["Open photo", "Find faces", "Cover plates", "Review export"],
    "voxel-photo-studio": ["Open photo", "Voxelize", "Rotate", "Save model"],
    "product-spin-studio": ["Add photos", "Align", "Spin", "Export HTML"],
    "lithophane-studio": ["Open photo", "Set shape", "Backlight", "Save 3MF"],
    "photo-cube-studio": ["Add photos", "Crop faces", "Rotate", "Save GLB"],
    "photo-flow-studio": ["Open photo", "Draw motion", "Freeze", "Save loop"],
    "photo-jigsaw": ["Pick photo", "Find edges", "Place pieces", "Play offline"],
    "photo-kaleidoscope": ["Open photo", "Set mirrors", "Twist", "Loop GIF"],
    "photo-music-box": ["Open photo", "Read color", "Play notes", "Save WAV"],
    "photo-delivery-checker": ["Add folder", "Check sizes", "Flag issues", "Save report"],
    "photo-redactor": ["Open photo", "Cover face", "Hide details", "Review copy"],
    "document-scanner": ["Add photos", "Find edges", "Clean paper", "Save PDF"],
    "lens-usage-analyzer": ["Open folder", "Read EXIF", "Compare primes", "Save report"],
    "photo-exposure-scopes": ["Open photo", "Read levels", "Find clipping", "Save report"],
    "lens-correction": ["Mark a bowed edge", "Trace the curve", "Correct distortion", "Check straight lines"],
    "hdr-exposure-fusion": ["Short exposure", "Middle exposure", "Long exposure", "Blend light and shadow"],
    "luminosity-masks": ["Select the highlights", "Inspect the mask", "Refine its strength", "Adjust the light"],
    "seam-carving": [
      "*Subject protection",
      "*Protect the portrait",
      "Remove background seams",
      "Adjust the width",
    ],
    watermark: [
      "*Logo background removal",
      "*Cut out the signature",
      "Position the watermark",
      "Adjust opacity",
    ],
    "saliency-map-generator": [
      "Compare visual contrast",
      "Reveal the heatmap",
      "Locate bright regions",
      "Compare with the photo",
    ],
    "color-palette-extractor": [
      "Sample colors from a photo",
      "Sample the sky",
      "Sample the landscape",
      "Read the HEX value",
    ],
    "exif-extractor": [
      "Inspect camera and GPS data",
      "Inspect metadata",
      "Strip the tags",
      "Save a clean copy",
    ],
    "image-forensics": [
      "*Synthetic image analysis",
      "Inspect JPEG errors",
      "Inspect the selected region",
      "*Compare model scores",
    ],
    "depth-map-generator": [
      "*Depth estimation",
      "*Estimate distance",
      "Inspect near and far layers",
      "Compare depth with color",
    ],
    "image-compressor": ["Compare file sizes", "Check the original", "Reduce quality", "Compare output size"],
    "image-converter": [
      "Convert photos in batches",
      "Choose a photo",
      "Convert to {format}",
      "Check the {format} file",
    ],
    "passport-photo": [
      "*Portrait isolation",
      "*Isolate the background",
      "Crop to 35 × 45 mm",
      "Arrange the print sheet",
    ],
    "exif-photo-border": [
      "Frame a photo with EXIF",
      "Add a border",
      "Place camera settings",
      "Switch the border color",
    ],
    "median-stacking": [
      "*Foreground exclusion",
      "Compare source frames",
      "*Mask moving subjects",
      "Blend the clear areas",
    ],
    "astrophotography-noise-reducer": [
      "*Night sky denoise",
      "*Measure sky grain",
      "*Keep faint stars",
      "Compare the cleaned sky",
    ],
    "milky-way-stacker": [
      "Choose night frames",
      "*Mask foreground",
      "Align stars",
      "Stack exposures",
    ],
    "ai-light-pollution-remover": [
      "Open a night photo",
      "*Estimate skyglow",
      "*Protect the skyline",
      "Reveal the stars",
    ],
    "ai-image-enhancer": [
      "Open a photo",
      "*Reduce noise",
      "*Restore detail",
      "Enlarge 2×",
    ],
    "ai-motion-blur-remover": [
      "Open a blurred photo",
      "Measure motion",
      "*Restore edges",
      "Compare at 100%",
    ],
    "film-negative-converter": [
      "Open the film scan",
      "Sample the film base",
      "Convert to a positive",
      "Save a 16-bit image",
    ],
    "color-match-lut": [
      "Choose a reference",
      "Sample the palette",
      "Match the colors",
      "Export a 3D LUT",
    ],
    "photo-scan-splitter": [
      "Open a sheet of prints",
      "Find separate edges",
      "Straighten each print",
      "Save numbered files",
    ],
    "perspective-correction": [
      "Mark the corners",
      "Trace the façade",
      "Align the verticals",
      "Export the correction",
    ],
    "pdf-redactor": ["Open PDF", "Find details", "Cover", "Check PDF"],
    "pdf-page-organizer": ["Add PDFs", "Drag pages", "Extract", "Download"],
    "pdf-to-text": [
      "Open a document",
      "Read the text layer",
      "Review each page",
      "Download editable text",
    ],
    "image-to-text": [
      "Level the photo",
      "Run local AI",
      "Check the readings",
      "Copy the result",
    ],
    "photo-culling": [
      "Group similar photos",
      "Find faces on device",
      "Compare sharpness",
      "Export your picks",
    ],
    "focus-stacking": [
      "Open a focus bracket",
      "Align three frames",
      "Blend sharp detail",
      "Inspect the focus map",
    ],
    "star-trail-stacking": [
      "*Sky detection",
      "*Isolate the sky",
      "Build star trails",
      "Keep the foreground still",
    ],
    "pdf-to-image": [
      "JPG, PNG or WebP",
      "Select pages and {format}",
      "Render each page",
      "Save the {format} files as ZIP",
    ],
    "image-to-pdf": ["Combine photos into a PDF", "Reorder photos", "Arrange the pages", "Save a PDF"],
    "pdf-compressor": [
      "Balance size and quality",
      "Check the PDF size",
      "Optimize images",
      "Compare output size",
    ],
    "csv-to-pdf": ["Turn rows into a report", "Open the spreadsheet", "Format the rows", "Change the theme"],
    "pdf-image-studio": [
      "Combine documents and photos",
      "Select a photo",
      "Rotate and crop",
      "Add it to the PDF",
    ],
    "text-case-converter": [
      "Select a passage",
      "Change capitalization",
      "Review spelling",
      "Accept a correction",
    ],
    "business-card-maker": [
      "Choose a color pair",
      "Add a name",
      "Flip the card",
      "Place a contact QR",
    ],
    "certificate-maker": [
      "*Signature isolation",
      "Personalize the name",
      "*Clean the signature",
      "Position the signature",
    ],
    "aerozone-gunnership": [
      "Patrol three districts",
      "Fly over district A",
      "Cover district B",
      "Guard district C",
    ],
    "qr-generator": ["A custom QR for your link", "Enter a link", "Generate a QR code", "Change the color"],
    "depth-motion-studio": [
      "*Depth-based parallax",
      "*Separate depth layers",
      "Move through the scene",
      "Export the animation",
    ],
    "json-workbench": ["Paste API data", "Format JSON", "Compare values", "Copy patch"],
    "csv-cleaner": ["Open CSV files", "Match columns", "Remove duplicates", "Save clean data"],
    "text-redactor": ["Paste text", "Find details", "Replace", "Copy result"],
    "bill-splitter": ["Add friends", "Enter costs", "Split bill", "Settle up"],
    "text-diff": ["Open two files", "Find edits", "Choose revisions", "Save merged text"],
    "meeting-planner": ["Add cities", "Compare clocks", "Find a time", "Save event"],
    "flashcard-studio": ["Make cards", "Recall", "Check answer", "Review"] ,
    "grade-calculator": ["Enter grades", "Set target", "Try scores", "Plan exam"],
    "study-planner": ["Add exams", "Set hours", "Schedule", "Track progress"],
    "api-key-generator": [
      "Generate a one-time key",
      "Choose the key length",
      "Generate a demo key",
      "Clear the result",
    ],
  };
  const cycleMs = 6200;

  function createScene(host, id) {
    let t = 0,
      cycle = 0,
      serial = 0;
    const updates = [],
      bindings = [];
    // Bind animated properties once. The animation loop never reparses markup.
    function el(tag, attrs, body = "") {
      const parts = [],
        live = [];
      for (const [k, val] of Object.entries(attrs)) {
        if (typeof val === "function") live.push([k, val]);
        else if (val != null) parts.push(`${k}="${val}"`);
      }
      if (live.length) parts.push(`data-track="${bindings.push(live) - 1}"`);
      return `<${tag} ${parts.join(" ")}>${body}</${tag}>`;
    }
    const g = (content, transform, opacity) => el("g", { transform, opacity }, content);
    const at = (x, y, s = 1, r = 0) => `translate(${x} ${y}) rotate(${r}) scale(${s})`;
    const rect = (x, y, width, height, fill = white, rx = 4, stroke = "none", extra = {}) =>
      el("rect", { x, y, width, height, fill, rx, stroke, ...extra });
    const dot = (cx, cy, r, fill, stroke = "none", extra = {}) =>
      el("circle", { cx, cy, r, fill, stroke, ...extra });
    const path = (d, stroke = ink, width = 2, fill = "none", extra = {}) =>
      el("path", {
        d,
        stroke,
        fill,
        "stroke-width": width,
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        ...extra,
      });
    const text = (x, y, label, size = 12, fill = ink, anchor = "middle", weight = 700, extra = {}) =>
      el(
        "text",
        {
          x,
          y,
          "font-size": size,
          fill,
          "text-anchor": anchor,
          "font-weight": weight,
          ...extra,
          _: typeof label === "function" ? label : undefined,
        },
        typeof label === "function" ? "" : label,
      );
    const use = (name, x = 0, y = 0, s = 1) => el("use", { href: "#pt-" + name, transform: at(x, y, s) });
    function clip(content, shape) {
      const uid = `pt-${id}-${serial++}`;
      return `<defs><clipPath id="${uid}">${shape}</clipPath></defs><g clip-path="url(#${uid})">${content}</g>`;
    }
    const photo = (art, x = 54, y = 8, w = 240) =>
      clip(use(art, x, y, w / 240), rect(x, y, w, (w * 7) / 12, white, 6));
    const clamp = (n) => Math.max(0, Math.min(n, 1));
    const ease = (n) => n * n * (3 - 2 * n);
    const f = (a, b) => ease(clamp((t - a) / (b - a)));
    const between = (a, b, start, end) => a + (b - a) * f(start, end);
    const show =
      (a, b = 11) =>
      () =>
        f(a, a + 0.35) * (1 - f(b, b + 0.35));
    const choose = (...list) => list[cycle % list.length];
    const chip = (x, y, w, label, fill = teal, color = white) =>
      rect(x, y, w, 24, fill, 6) + text(x + w / 2, y + 16, label, 11.5, color);
    const label = (x, y, word) => text(x, y, word, 11, muted, "start", 650);
    const paper = (x, y, w, h) => rect(x, y + 2, w, h, "#e4eaed", 6) + rect(x, y, w, h, white, 6, line);
    const arrow = (x = 155, y = 86) => g(path("M0 0H31M23-8 31 0 23 8", teal, 2.5), at(x, y));
    const range = (x, y, w, amount, color = teal) =>
      rect(x, y - 2, w, 4, "#dbe4e8", 2) +
      rect(x, y - 2, () => w * amount(), 4, color, 2) +
      dot(() => x + w * amount(), y, 6, white, color, { "stroke-width": 2.5 });
    const badge = (x, y, str) => chip(x, y, 45, str, red);
    const border = (x, y, w, h, color = white) =>
      rect(x, y, w, h, "none", 1, color, { "stroke-width": 1.6 }) +
      [
        [x, y],
        [x + w, y],
        [x, y + h],
        [x + w, y + h],
      ]
        .map(([a, b]) => rect(a - 3, b - 3, 6, 6, white, 1, blue))
        .join("");
    let still = false,
      frame = 7.8,
      scene = "",
      route = [];
    function cursor() {
      if (!route.length) return "";
      function position(point, dim) {
        if (dim === 1 && point[0] === 2.2 && (id === "image-converter" || id === "pdf-to-image"))
          return 85 + 84 * (cycle % 3);
        if (dim === 1 && point[0] === 6 && id === "bg-remover") return 235 + 24 * (cycle % 3);
        return point[dim];
      }
      function coord(dim) {
        for (let i = 1; i < route.length; i++) {
          if (t <= route[i][0])
            return between(position(route[i - 1], dim), position(route[i], dim), route[i - 1][0], route[i][0]);
        }
        return route[route.length - 1][dim];
      }
      const clicks = route.filter((point) => point[3]);
      const age = () => {
        for (let i = clicks.length - 1; i >= 0; i--)
          if (t >= clicks[i][0]) return Math.min(2, t - clicks[i][0]);
        return 2;
      };
      return g(
        dot(0, 0, () => 4 + age() * 28, "none", blue, {
          "stroke-width": 2,
          opacity: () => clamp(1 - age() * 2),
        }) + path("M0 0 2 20 7 15 12 23 16 21 11 13 19 12Z", white, 1.8, ink),
        () =>
          at(
            Math.min(327 - inset, coord(1)),
            Math.min(166, coord(2)),
            1 - 0.18 * Math.sin(Math.PI * clamp(age() / 0.42)),
          ),
        () => (still ? 0 : f(0.05, 0.38) * (1 - f(8.9, 9.5))),
      );
    }

    // Trace the edge of the illustrated subject without repainting the photo.
    const silhouette = "M53 140Q56 111 84 101Q66 86 77 53C76 0 158-6 161 46Q177 78 155 105Q181 105 187 140Z";
    function isolate(start, end, y = 8) {
      const edge = () => 1 - f(start, end - 0.45);
      return g(
        path(silhouette, "#5bffca", 2.2, "#18edb8", {
          pathLength: 1,
          "stroke-dasharray": 1,
          "stroke-dashoffset": edge,
          "fill-opacity": 0.2,
        }),
        at(54, y),
        show(start, end),
      );
    }
    function scanner(x, y, w, h, start, end) {
      const top = () => between(y, y + h, start, end);
      return g(
        rect(x, () => top() - 3, w, 7, "#4bcaff", 2, "none", { opacity: 0.26 }) +
          rect(x, top, w, 1.7, white, 1),
        null,
        show(start, end - 0.28),
      );
    }
    function complete(x, y, start) {
      return g(
        dot(0, 0, 10, teal, white, { "stroke-width": 1.6 }) +
          path("M-4 0l3 3 6-6", white, 2.1, "none", {
            pathLength: 1,
            "stroke-dasharray": 1,
            "stroke-dashoffset": () => 1 - f(start + 0.22, start + 0.8),
          }),
        () => at(x, y, 0.6 + 0.4 * f(start, start + 0.5)),
        () => (still ? 0 : f(start, start + 0.35) * (1 - f(9.52, 9.87))),
      );
    }
    function detail() {
      switch (id) {
        case "bg-remover":
          return isolate(0.12, 2.85) + scanner(55, 12, 238, 130, 0.1, 1.8);
        case "bg-blur":
          return (
            isolate(0.1, 2.45) +
            g(
              repeat(8, (i) =>
                dot(
                  i < 4 ? 78 + i * 6 : 254 + i * 3,
                  30 + (i % 4) * 28,
                  () => 6 + 5 * Math.sin(i + t * 0.8),
                  white,
                  white,
                  { opacity: 0.2 },
                ),
              ),
              null,
              () => (still ? 0 : 0.9 * f(1.2, 4) - 0.4 * f(4.5, 6)),
            )
          );
        case "content-aware-fill":
          return (
            scanner(110, 36, 61, 66, 4.7, 6.8) +
            g(
              clip(
                use("dunes", 54, 8),
                dot(139, 65, () => 42 * f(4.8, 6.6), white),
              ),
              null,
              show(4.7, 7.4),
            ) +
            complete(276, 130, 7.5)
          );
        case "seam-carving":
          return isolate(0.35, 4, 9);
        case "watermark":
          return scanner(66, 25, 70, 30, 0.25, 1.85);
        case "median-stacking":
          return (
            g(
              repeat(3, (i) =>
                g(
                  path("M-6-31a6 6 0 1 1 12 0l3 20-3 12h-12l-3-12Z", "#91ffda", 1.5, "#18edb8", {
                    "fill-opacity": 0.55,
                  }),
                  at([112, 160, 219][i], 120),
                  () => (Math.min(2, Math.floor(t / 1.3)) === i ? 1 : 0),
                ),
              ),
              null,
              show(0.38, 5.25),
            ) + complete(261, 24, 6.6)
          );
        case "star-trail-stacking":
          return clip(
            g(
              path("M39 5H309V129L251 81 204 133 154 103 108 123 70 95 39 129Z", "#78f2d5", 1.6, "#20e6bf", {
                "fill-opacity": 0.24,
              }),
              null,
              show(0.3, 2.35),
            ) + scanner(39, 7, 270, 103, 0.15, 2.1),
            rect(39, 5, 270, 142, white, 7),
          );
        case "image-forensics":
          return g(
            paper(79, 26, 190, 103) +
              text(93, 48, "Example scores", 12, ink, "start") +
              ["Synthetic", "Camera"]
                .map(
                  (name, i) =>
                    text(93, 70 + i * 19, name, 11, muted, "start") +
                    rect(157, 61 + i * 19, 94, 9, "#e0eaf0", 3) +
                    rect(157, 61 + i * 19, () => [55, 39][i] * f(6.85, 7.95), 9, i ? teal : blue, 3),
                )
                .join("") +
              text(174, 116, "Scores are not proof", 11, muted),
            null,
            show(6.4, 9.5),
          );
        case "depth-map-generator":
          return scanner(56, 12, 236, 130, 0.2, 2.35);
        case "depth-motion-studio":
          return clip(
            g(
              rect(54, 8, 240, 140, "#1c345a") +
                path("M54 116 119 66 139 73 165 20 246 104 294 70V148H54Z", "none", 0, "#97a7bc") +
                path("M54 95 118 116 208 135 294 89V148H54Z", "none", 0, "#e1e9ef"),
              null,
              show(0.35, 2.1),
            ) + scanner(54, 10, 240, 131, 0.35, 2.25),
            rect(53, 8, 242, 141, white, 6),
          );
        case "certificate-maker":
          return scanner(43, 153, 51, 20, 3.8, 5.15);
        case "pdf-to-image": {
          const zipped = () => f(7.85, 8.98);
          const sheets = repeat(2, (i) =>
            g(
              photo(i ? "bay" : "alps", 0, 0, 77),
              () =>
                at(
                  205 + 19 * i - 75 * zipped(),
                  19 + i * 62 + (60 - i * 62) * zipped(),
                  1 - 0.85 * zipped(),
                  i ? 4 : -4,
                ),
              () => f(7.75, 7.96) * (1 - f(8.45, 8.98)),
            ),
          );
          return (
            sheets +
            g(
              path("M153 78h18l5 6h28v35h-51Z", ink, 1.5, gold) +
                path("M154 90h50v29h-50Z", ink, 1.5, "#ffdb86") +
                text(179, 109, "ZIP", 12, ink),
              () => at(0, 8 * (1 - zipped())),
              show(8.32),
            ) +
            complete(203, 86, 8.86)
          );
        }
        case "mesh-warping":
          return g(
            repeat(2, (i) =>
              dot(
                174,
                () => 78 + 34 * f(1, 3) - 70 * f(4, 6) + 18 * f(8, 9),
                () => 10 + 12 * ((t + i * 0.6) % 1.2),
                "none",
                white,
                { "stroke-width": 1.4, opacity: () => 1 - ((t + i * 0.6) % 1.2) / 1.2 },
              ),
            ),
            null,
            () => (still ? 0 : f(0.9, 1.25) * (1 - f(8.9, 9.25))),
          );
        case "saliency-map-generator":
          return g(
            dot(131, 69, () => 15 + 14 * f(1.8, 3.3), "none", white, {
              "stroke-dasharray": "5 4",
              "stroke-width": 1.7,
            }) + dot(231, 46, 14, "none", white, { "stroke-dasharray": "4 3" }),
            null,
            show(3.2, 4.7),
          );
        case "api-key-generator":
          return (
            g(
              rect(49, 60, 250, 45, ink, 6) + text(61, 87, "Key cleared", 14, "#99f0ce", "start"),
              null,
              show(7.1),
            ) + complete(282, 82, 7.35)
          );
        case "text-case-converter":
          return (
            g(
              path("M46 153h168", teal, 2, "none", {
                pathLength: 1,
                "stroke-dasharray": 1,
                "stroke-dashoffset": () => 1 - f(7.1, 8.3),
              }),
              null,
              show(7.1),
            ) + complete(292, 139, 8.1)
          );
        case "exif-photo-border":
          return g(
            path("M63 146V18h222v128H63Z", white, 2, "none", {
              pathLength: 1,
              "stroke-dasharray": 1,
              "stroke-dashoffset": () => 1 - f(1.1, 3),
            }),
            null,
            show(1, 3),
          );
        case "image-to-pdf":
          return complete(308, 27, 7.95);
        case "pdf-compressor":
        case "image-compressor":
          return complete(129, 28, 8);
        case "qr-generator":
          return scanner(201, 35, 118, 115, 3.95, 5.55) + complete(319, 151, 7.6);
        case "image-converter":
          return complete(310, 41, 6.1);
        case "csv-to-pdf":
          return complete(306, 30, 7.2);
        case "passport-photo":
          return isolate(0.1, 2.4, 13);
        case "color-palette-extractor":
          return complete(282, 151, 6.8);
        case "exif-extractor":
          return complete(133, 45, 7.15);
        case "pdf-image-studio":
          return complete(113, 25, 8.15);
        default:
          return "";
      }
    }

    const features = {};

    features["bg-remover"] = () => {
      frame = 3.95;
      const x = () => between(54, 294, 1.1, 4);
      scene =
        photo("bay") +
        clip(rect(54, 8, 240, 140, "url(#pt-alpha)", 6), rect(0, 0, x, 150)) +
        g(
          rect(54, 8, 240, 140, () => choose("#b0e7dd", "#ffd18f", "#ccc5fd"), 6),
          null,
          show(6.1),
        ) +
        use("person", 54, 8) +
        g(
          path(() => `M${x()} 9v138`, white),
          null,
          show(1, 3.7),
        ) +
        chip(54, 158, 91, "Remove") +
        label(161, 174, "Backdrop") +
        ["#b0e7dd", "#ffd18f", "#ccc5fd"]
          .map((c, i) => dot(235 + 24 * i, 170, 9, c, () => (t > 6 && i === cycle % 3 ? ink : line)))
          .join("");
      route = [
        [0, 80, 120],
        [1, 96, 164, 1],
        [4, 246, 72],
        [6, 235, 166, 1],
        [9, 304, 126],
      ];
    };
    features["bg-blur"] = () => {
      const a = () => 0.08 + 0.85 * f(1.2, 4) - 0.5 * f(5, 6) + 0.39 * f(6.8, 8);
      scene =
        `<defs><filter id="pt-soft">${el("feGaussianBlur", { stdDeviation: () => a() * 7 })}</filter></defs>` +
        clip(
          '<g filter="url(#pt-soft)">' + use("alps", 30, -6, 1.2) + "</g>" + use("person", 54, 8),
          rect(54, 8, 240, 140, white, 6),
        ) +
        label(55, 174, "Blur") +
        range(104, 170, 146, a) +
        text(276, 174, () => Math.round(a() * 100) + "%");
      route = [
        [0, 60, 85],
        [1.2, 116, 167, 1],
        [4, 240, 167],
        [5, 240, 167],
        [6, 167, 167],
        [6.8, 167, 167],
        [8, 224, 167],
        [9, 306, 110],
      ];
    };
    features["content-aware-fill"] = () => {
      frame = 0.65;
      const mark = "M115 69l8-15 2 24 11-32-1 34 11-31-2 31 11-24-2 19 9-8";
      scene =
        photo("dunes") +
        g(
          path("M128 71l8 21h8l9-21", "#422439", 1) +
            dot(140, 62, 20, red) +
            path("M140 42Q119 60 140 82Q161 60 140 42", white, 1, white) +
            rect(135, 89, 10, 7, ink, 1) +
            path(mark, "#f72b65", 13, "none", {
              pathLength: 1,
              "stroke-dasharray": 1,
              "stroke-dashoffset": () => 1 - f(0.9, 3.6),
              opacity: 0.72,
            }),
          null,
          () => 1 - f(5.7, 6.6),
        ) +
        chip(56, 158, 76, "Brush") +
        chip(140, 158, 76, "Fill", () => (t > 4.7 ? teal : ink)) +
        text(258, 174, () => (t < 4.7 ? "Mask" : t < 6.5 ? "Filling…" : "Repaired"), 11, teal);
      route = [
        [0, 87, 164, 1],
        [0.9, 115, 69],
        [2, 132, 48],
        [3, 149, 78],
        [3.6, 162, 66],
        [4.7, 180, 166, 1],
        [7, 270, 98],
        [9, 310, 116],
      ];
    };
    features["mesh-warping"] = () => {
      // Warp the lines and the striped design with the same displacement field.
      const dy = (x, y) =>
        Math.sin((Math.PI * x) / 240) *
        Math.sin((Math.PI * y) / 140) *
        (34 * f(1, 3) - 70 * f(4, 6) + 18 * f(8, 9));
      const point = (x, y) => `${x + 54} ${y + 8 + dy(x, y)}`;
      const curve = (y) => "M" + repeat(25, (i) => point(i * 10, y) + " ");
      scene =
        clip(
          rect(54, 8, 240, 140, "#142f4f") +
            repeat(12, (i) =>
              path(() => curve(5 + i * 12), ["#36b1ab", "#f6b44b", "#ef725e", "#f9edda"][i % 4], 9),
            ),
          rect(54, 8, 240, 140, white, 6),
        ) +
        repeat(
          5,
          (i) =>
            path(() => curve(i * 35), ink, 1) +
            path(() => `M${point(i * 60, 0)}V148`, ink, 1) +
            repeat(5, (j) =>
              dot(i * 60 + 54, () => 8 + j * 35 + dy(i * 60, j * 35), i === 2 && j === 2 ? 6 : 3, white, blue),
            ),
        ) +
        label(54, 174, "Control mesh") +
        text(264, 174, "5 × 5", 13, blue);
      route = [
        [0, 270, 144],
        [1, 174, 78, 1],
        [3, 174, 112],
        [4, 174, 112],
        [6, 174, 42],
        [8, 174, 42],
        [9, 174, 60],
      ];
    };
    features["photo-print-studio"] = () => {
      const paper = rect(45, 5, 258, 154, white) + photo("alps");
      const copies = [[8, 1], [166, 1], [8, 80], [166, 80]];
      scene = g(paper, null, () => 1 - f(2.7, 3.4));
      copies.forEach(([x,y], i) => {
        scene += g(paper, () => "translate("+x+" "+y+") scale(.49)", () => f(2.8 + i*.48, 3.4 + i*.48) * (1-f(6,6.5)));
      });
      scene += g(paper, null, () => f(6,6.6)) +
        g(path("M174 8V151 M54 78H294", white, 3), null, () => f(6.6,7.3)) +
        label(38,174, "Size") + range(88,170,120,()=>.2+.7*f(1,2.6)) +
        text(258,174,()=>f(6,6.4)>.5?"Poster":f(2.9,3.3)>.5?"4 prints":"300 PPI");
      route = [[0,100,168],[1,112,168,1],[2.6,196,168],[3.2,82,51,1],[4.5,234,116],[6,254,174,1],[7.5,174,78],[9,281,141]];
    };
    features["sensor-dust-remover"] = () => {
      scene = photo("alps");
      const marks = [[95, 36], [186, 55], [246, 29]];
      let routePoints = [];
      marks.forEach(([x, y], i) => {
        const start = 2.1 + 2 * i;
        const opacity = () => 1 - f(start, start + .7);
        for (const r of [7, 5, 3]) {
          scene += g(dot(x, y, r, "#15202e"), null, () => .24 * opacity());
        }
        scene += g(dot(x, y, 11, "none", "#ffcd55"), null, () => f(.4, 1.2) * opacity());
        scene += g(dot(x, y, () => 9 + 10 * f(start, start + .9), "none", white), null,
          () => f(start-.1, start+.1) * (1 - f(start+.1, start+.9)));
        routePoints.push([start-.3,x,y],[start,x,y,1]);
      });
      scene += label(42, 174, "Heal") + range(95, 170, 148, () => f(2, 6.8)) +
        text(270,174,()=>[2.4,4.4,6.4].filter(t=>f(t,t+.1)>.5).length+" / 3");
      route = [[0,132,170], ...routePoints, [7.4,167,112], [9.3,246,117]];
    };
    features["timelapse-deflicker"] = () => {
      scene = photo("alps") +
        g(rect(54,7,240,142,"#102038"),null,()=> (.25 + .16*Math.sin(12*f(0,1.5)+10*f(1.5,3.5))) * (1-f(3,5)))+
        rect(54,98,240,52,"#102230")+
        g(path("M63 124 L85 107 107 139 129 110 151 135 173 113 195 140 217 119 239 139 261 120 285 144","#ffc279",2), null,()=>1-.55*f(3,5))+
        g(path("M63 117 L85 117 107 120 129 120 151 123 173 123 195 126 217 126 239 129 261 129 285 132","#55f6c3",3),null,()=>f(3,5))+
        g(path("M64 101V147",white,1),()=>"translate("+(218*f(5,8.6))+" 0)")+
        label(46,174,"Smooth") + range(112,170,112,()=>f(1.8,5)) + text(262,174,()=>f(5,6)>.5?"MP4":"EV")
      route=[[0,78,65],[1.8,112,170,1],[5,224,170,1],[6,104,123],[8.5,280,129],[9,260,171,1]]
    };
    features["star-trails-cleaner"] = () => {
      scene = rect(49, 6, 250, 146, "#10223c",6);
      for(let j=0;j<64;j++)scene+=dot(55+(j*91)%236,11+(j*j*11+j*13)%130,.6+(j%4)*.26,"#dceefd");
      const track="M64 112L285 30",dash="M96 20L251 132";
      scene+=g(path(track,white,1.65),null,()=>1-f(3.5,4.3))+
        g(path(dash,"#ffc690",1.6,"none",{"stroke-dasharray":"6 4"}),null,()=>1-f(6,7))+
        g(path(track,"#41efca",5),null,()=>.6*f(.8,2)*(1-f(3.5,4.3)))+
        g(path(dash,"#41efca",5),null,()=>.6*f(4.3,5.5)*(1-f(6,7)))+
        label(47,174,"Repairs")+range(114,170,104,()=>.5*f(3.5,4.3)+.5*f(6,7))+
        text(260,174,()=>f(6,7)>.5?"2 / 2":f(3.5,4.3)>.5?"1 / 2":"0 / 2");
      route=[[0,64,112],[.8,64,112,1],[2.6,285,30,1],[3.8,181,70,1],[4.3,96,20],[5.7,251,132,1],[6.4,163,66,1],[8.4,245,122]];
    };
    features["astro-star-reduction"] = () => {
      scene = rect(49, 6, 250, 146, "#10223c",6);
      for(let j=0;j<24;j++) scene+=g(dot(104+j*6,122-j*4+Math.sin(j*2)*9,23,"#809bdc"),null,()=>.065);
      for(let j=0;j<92;j++){
        const x=55+(j*91)%236,y=13+(j*j*11+j*13)%130;
        const r=.65+((j*23)%9)*.31;
        const fade=()=>f(3,5.5)*(1-f(7.1,7.7))+f(8,8.6);
        scene+=dot(x,y,()=>r*(1-.53*fade()),j%4===1?"#ffe4bd":"#dceefd");
        if(j%9===5)scene+=g(dot(x,y,r+3,"none","#52ffc6"),null,()=>f(.5,1.4)*(1-f(2.6,3.3)));
      }
      scene+=label(46,174,"Reduce")+range(106,170,110,()=>.6*f(3,5.5))+
        text(260,174,()=>Math.round(60*f(3,5.5))+"%");
      route=[[0,95,38],[2,161,106],[3,106,170,1],[5.5,172,170,1],[6.7,209,104],[8.5,272,52]];
    };
    features["slit-scan-studio"] = () => {
      scene = rect(49,6,250,146,"#081223",6);
      for(let j=0;j<56;j++){
        const x=54+j*4.3;
        scene+=g(rect(x,77+33*Math.sin(j*.14),4.5,16+11*Math.sin(j*.34),j<19?"#16c9dd":j<36?"#a084fb":"#ff7756",1),null,()=>f(.5+j*.1,1+j*.1));
      }
      scene+=g(path("M55 15V143",white,2),()=>"translate("+(238*f(.5,6.1))+" 0)",()=>1-f(6.1,6.6))+
      label(48,174,"Scan")+range(91,170,133,()=>f(.5,6.1))+text(258,174,()=>Math.round(100*f(.5,6.1))+"%");
      route=[[0,55,72],[.5,55,80,1],[6.1,290,80,1],[8.2,258,170]];
    };
    features["panorama-reframe"] = () => {
      scene = rect(46,6,256,146,"#62a8cc",6)+dot(203,54,18,"#fff0c0");
      for(let j=0;j<32;j++){
        const x=46+j*8;
        const top=81+17*Math.sin(.5*j)+7*Math.cos(1.5*j);
        scene+=rect(x,top,8.2,150-top,"#325b72",0)+rect(x,110,8.2,40,"#153949",0);
      }
      const zoom=()=>f(1,3.7)*(1-f(6.5,8));
      scene+=g(rect(0,0,116,94,"none",2,white,2),()=>"translate("+(56+116*zoom())+" 24)")+
        g(dot(174,78,70,"#add8de")+dot(174,78,44,"#21516c")+dot(174,78,31,"#143246")+dot(211,42,8,"#ffdf89"),null,()=>f(3.7,4.3)*(1-f(6.4,7.2)));
      scene+=label(46,174,"Pan")+range(91,170,133,zoom)+text(262,174,()=>Math.round(180*zoom())+"°");
      route=[[0,96,70],[1,107,70,1],[3.7,224,70,1],[5.5,246,143],[8,93,170]];
    };
    features["starburst-filter"] = () => {
      scene = rect(46,6,256,146,"#101c41",6);
      for(let i=0;i<19;i++){
        const y=65+((i*47)%44),x=51+13*i;
        scene+=rect(x,y,13,148-y,"#263961",0);
        for(let k=0;k<4;k++)scene+=rect(x+3,y+4+8*k,5,3,k%2?"#dc9a57":"#779bd5",0);
      }
      const angle=()=>65*f(3.2,6.3);
      for(const [x,y,r] of [[91,84,22],[156,56,42],[242,86,32],[200,121,16]]){
        scene+=dot(x,y,3,"#fff6b5");
        let rays="";
        for(let j=0;j<3;j++)rays+=g(path("M-"+r+" 0L0 -1.9L"+r+" 0L0 1.9Z","#ffda82",1),()=>"rotate("+(j*60)+")");
        scene+=g(rays,()=>"translate("+x+" "+y+") rotate("+(15+angle())+") scale("+f(.9,2.6)+")",()=>f(.9,1.6));
      }
      scene+=label(46,174,"Angle")+range(96,170,126,()=>angle()/90)+text(262,174,()=>Math.round(15+angle())+"°");
      route=[[0,91,84],[1,156,56,1],[3.2,95,170,1],[6.3,184,170,1],[8,270,145]];
    };
    features["stereo-photo-studio"] = () => {
      scene = rect(46,6,256,146,"#e9f4fb",6);
      const align=()=>f(1.8,5.3)*(1-f(7.6,8.6));
      for (const sign of [-1,1]) {
        const ink=sign===1?"#00abc2":"#da3749";
        const balloon=dot(0,-10,31,"none",ink)+path("M-25 7L-9 37H9L25 7 M-9 37V49H9V37 M0 -41V20",ink,2)+
          path("M-53 43L-28 14L-13 30 M19 31L29 23L55 43",ink,2);
        scene+=g(balloon,()=>"translate("+(174+sign*(65-62*align()))+" "+(74+sign*(7-7*align()))+")");
      }
      scene+=label(46,174,"Align")+range(96,170,126,align)+text(262,174,()=>Math.round(100*align())+"%");
      route=[[0,79,83],[1.8,238,75,1],[5.3,177,74,1],[7,222,170],[8.4,258,170]];
    };
    features["photo-mosaic"] = () => {
      scene = rect(46,6,256,146,"#ffc296",6) + dot(199,62,36,"#fff0b2") + path("M46 120L109 72L170 121L231 92L302 118V152H46Z","#254564",1,"#254564");
      for(let y=0;y<9;y++) for(let x=0;x<16;x++){
        const tone = y>6+Math.sin(x*.76)?"#1d4057":y>5+Math.sin(x*.84)?"#556a88":(x-9)**2+(y-3)**2<6?"#fff4ae":y<2?"#ea8a79":"#ffc296";
        const delay=.45+x*.24+y*.19;
        scene+=g(rect(46+x*16,6+y*16,15,15,tone,1)+dot(51+x*16,11+y*16,1.7,"#ffffff80")+path("M"+(47+x*16)+" "+(19+y*16)+"l6 -5l6 5","#ffffff60",1),null,()=>f(delay,delay+.48));
      }
      scene+=label(46,174,"Tiles")+range(96,170,126,()=>f(.5,6))+text(262,174,()=>Math.round(144*f(.5,6))+"");
      route=[[0,79,83],[1.8,238,75,1],[5.3,177,74,1],[7,222,170],[8.4,258,170]];
    };
    features["reflection-studio"] = () => {
      const sky="#c2e6f5";
      const mountain=path("M26 82 L88 34 L114 56 L166 17 L211 65 L257 39 L305 82 Z","#325d77",1,"#325d77");
      scene=rect(25,7,281,135,sky,4)+mountain+rect(25,82,281,60,"#407b96",0)
        +g(mountain,()=> "translate(0 149) scale(1 -.82)",()=>Math.min(1,t*.9))
        +Array.from({length:19},(_,i)=>g(rect(42+(i*73)%190,86+i*2.7,20+(i*23)%38,1.6,"#b9e6f2",1),()=>at(9*Math.sin(t*3+i),0,1),()=>Math.min(.86,t*.4))).join("")
        +g(rect(25,81,281,1.5,white,0)+rect(147,77,36,10,white,3),()=>at(0,0,t<2.2?1:0))
        +text(165,163,()=>t<2?"Place the waterline":t<4?"Animate ripples":"Save a water loop",13);
      route=[[0,160,77],[1,163,82,1],[2,118,98],[4,258,117,1],[6,176,152,1]];
    };
    features["low-poly-studio"] = () => {
      const facets=[
        ["M26 134 94 49 130 134Z","#3a7787"],["M94 49 153 83 130 134Z","#65aba2"],
        ["M130 134 196 22 208 134Z","#287081"],["M196 22 267 92 208 134Z","#184058"],
        ["M208 134 278 70 305 134Z","#4d958b"],["M26 134 153 104 208 134Z","#173854"],
        ["M153 104 305 134 208 134Z","#4c909f"],["M196 22 177 55 206 51Z","#fff"],
        ["M196 22 225 51 206 51Z","#dbf6ff"]];
      scene=rect(25,7,281,128,"#d6edf9",4)
       +path("M26 134 94 49 153 83 196 22 267 92 278 70 305 134Z","#92c3d4",1,"#92c3d4")
       +facets.map(([d,col],i)=>g(path(d,"#fff",1,col),()=>at(0,0,Math.min(1,Math.max(0,(t-.3-i*.23)*3))))).join("")
       +[[94,49],[153,83],[196,22],[208,134],[278,70],[153,104]].map(([x,y])=>g(rect(x-3,y-3,6,6,"#ffae38",2),()=>at(0,0,t>2.5&&t<4.5?1:0))).join("")
       +text(165,163,()=>t<2?"Build a triangle mesh":t<4.5?"Refine the points":"Export SVG paths",13);
      route=[[0,47,117],[1,94,49,1],[2,196,22,1],[3,152,83,1],[4,153,104,1],[6,236,151,1]];
    };
    features["halftone-studio"] = () => {
      const inks=["#0194c9","#e80070","#ffbf10","#132337"];
      scene=rect(25,6,280,131,"#f3f7f9",6)
       +inks.map((ink,k)=>{
         let marks="";
         for(let j=0;j<8;j++)for(let i=0;i<13;i++){
           const x=i-6,y=j-3.5;
           const value=Math.max(0,1-Math.abs(Math.hypot(x,y)-2.5)*.38);
           if(value<.08)continue;
           const size=2+value*(6+k*.45);
           marks+=rect(x*14-size/2,y*14-size/2,size,size,ink,size/2);
         }
         return g(marks,()=>{
           const spread=Math.min(1,Math.max(0,(t-2.5)*1.6));
           return "translate("+(165+(k-1.5)*(3+63*spread))+" "+(70+(k%2)*4)+") scale("+(1-.66*spread)+")";
         },()=>Math.min(.86,Math.max(0,(t-k*.42)*2)));
       }).join("")
       +text(165,163,()=>t<1.9?"Layer four inks":t<4?"Separate the plates":"Export vector screens",13);
      route=[[0,58,91],[1,122,57,1],[2,201,82,1],[3,68,93],[4,168,61],[5,263,74,1],[6,207,152,1]];
    };
    features["double-exposure"] = () => {
      const mix=()=>f(1,4.6)*(1-.4*f(5.5,7.5));
      scene=rect(46,6,256,146,"#edf3f7",6);
      const head="M86 151Q108 139 128 121L128 104Q81 26 165 13Q213 9 214 61L230 81L218 84L215 107L183 111L183 131L232 151Z";
      scene+=path(head,"#162b43",1,"#162b43");
      const ridge=dot(168,56,18,"#ffd480")+path("M119 86L147 54L163 75L187 49L213 83L210 101L180 106L164 125L131 103Z","#48868b",1,"#48868b")+path("M135 111L155 79L175 99L193 86L210 101L181 107L163 127Z","#214e6b",1,"#214e6b");
      scene+=g(ridge,()=>"translate("+(86*(1-f(1.3,4.2)))+" 0)",mix);
      scene+=label(46,174,"Blend")+range(96,170,126,mix)+text(262,174,()=>Math.round(100*mix())+"%");
      route=[[0,129,83],[1.3,253,77,1],[4.2,167,69,1],[5.5,222,170],[7.5,172,170,1]];
    };
    features["depth-of-field"] = () => {
      scene=rect(19,6,310,135,"#e6f3f7",8);
      scene+=path("M19 105L104 30 167 83 225 34 329 104","#668e9c",3);
      scene+=rect(19,104,310,32,"#b6dacc",3);
      const n=()=>[2,4,5.6,8,11,16][Math.floor(5*f(1,5))];
      const near=()=>5000*1225/(1225+4965*n()*.03);
      scene+=g(rect(0,0,150,135,"#159670",6),()=>"translate("+(19+near()/40)+" 6) scale("+(0.5+0.95*f(1,5))+" 1)",()=>.24);
      [65,156,274].forEach((x,i)=>{
        scene+=path("M"+x+" 107v-32","#27424e",4)+dot(x,69,15,"#2d7665");
        scene+=g(dot(x,69,21,"none","#008369"),null,()=>[f(4,5),1,f(3,4)][i]);
      });
      scene+=rect(27,14,75,25,"#fff",4)+text(40,31,()=>"f/"+n(),14,"#16334b");
      scene+=rect(162,109,154,22,"#fff",4)+text(171,125,()=>"Near "+(near()/1000).toFixed(2)+" m");
      scene+=label(22,170,"Aperture")+range(99,166,160,()=>f(1,5))+label(278,170,"Save");
      route=[[0,154,77,1],[1,98,165,1],[5,259,165,1],[6,237,119],[7.5,301,168,1]];
    };
    features["nd-filter-calculator"] = () => {
      scene=rect(22,6,304,138,"#112f40",7);
      const stops=()=>Math.round(10*f(1,3.6));
      scene+=text(40,33,()=>"Test   1/8 s",13,"#fff")+text(40,62,()=>stops()+" stops",15,"#a0efd6");
      scene+=text(40,103,()=>((2**stops())/8).toString()+" s",26,"#fff");
      scene+=dot(245,75,50,"#1c4555","#98ded1");
      for(let i=0;i<24;i++){
        const angle=Math.PI*i/12;
        scene+=dot(245+43*Math.sin(angle),75-43*Math.cos(angle),1.7,"#85e6c8");
      }
      scene+=text(213,81,()=>String(Math.round(128*(1-f(4,7.7)))).padStart(3,"0")+" s",18,"#fff");
      scene+=label(30,174,"Filter")+range(90,170,144,()=>stops()/10)+label(253,174,"Timer");
      route=[[0,73,35],[1,90,170,1],[3.6,236,170,1],[4,271,169,1],[7.7,271,97]];
    };
    features["camera-clock-sync"] = () => {
      scene=rect(18,6,310,137,"#112f40",7);
      ["A","B"].forEach((v,i)=>{
        const y=33+i*49;
        scene+=text(31,y+5,()=>v,14,"#fff")+path("M60 "+y+"h242","#496776",2);
        for(let j=0;j<3;j++){
          scene+=g(rect(-15,-11,30,22,i?"#95bbfa":"#89e2c4",3)+path("M-12 7L-4-5 1 3 6-2 12 7","#22445b",2),()=>"translate("+(87+j*73+i*48*(1-f(2.2,4.7)))+" "+y+")",()=>f(.1+j*.2,.55+j*.2));
        }
      });
      scene+=text(31,126,()=>f(2.2,4.7)<1?"Camera B   +00:02:17":"Camera clocks aligned",13,"#cdf9e8");
      scene+=label(22,172,"Offset")+range(80,167,143,()=>1-f(2.2,4.7))+label(249,172,"ZIP");
      route=[[0,135,80],[1.8,220,167,1],[2.2,220,167,1],[4.7,81,167,1],[5.5,86,83],[7.5,260,169,1]];
    };
    features["shot-list-planner"] = () => {
      scene = rect(14, 6, 318, 140, "#e8eff5", 6) + rect(38, 16, 270, 120, "#fff", 4)
        + rect(38, 16, 270, 28, "#142f40", 3) + text(132, 35, "PORTRAIT SESSION", 12, "#ffffff");
      ["Headshot", "Walking", "Backlight"].forEach((label, i) => {
        const y = 63 + i * 28, start = 1.5 + i * 1.3;
        scene += text(83, y, ["16:00", "16:15", "16:25"][i], 12, "#476580")
          + text(170, y, label, 12) + rect(249, y - 12, 16, 16, "#dce9e7", 3)
          + g(rect(249, y - 12, 16, 16, "#00735a", 3) + text(257, y, "✓", 12, "#fff"),
            () => "translate(0 0)", () => f(start, start + .2));
      });
      scene += text(171, 171, () => t > 4.4 ? "3 of 3 complete" : "Shot list", 13);
      route = [[0,65,35],[1.5,257,58,1],[2.8,257,86,1],[4.1,257,114,1],[5.6,170,170,1],[7,280,156]];
    };
    features["selective-color"] = () => {
      scene = rect(14, 6, 318, 140, "#172b39", 6);
      ["#f05245", "#f79a32", "#efcb4c", "#54ae71", "#21bcae", "#4985cb", "#ab72dc", "#d56ca1"].forEach((c, i) => {
        scene += rect(31 + 36 * i, 23, 29, 18, c, 6);
      });
      scene += rect(34, 60, 96, 66, "#4985cb", 5)
        + g(rect(34, 60, 96, 66, "#17bba7", 5), () => "translate(0 0)", () => f(1.5, 3.5))
        + text(223, 77, "BLUE HUE", 12, "#fff")
        + rect(156, 99, 138, 5, "#819dac", 2)
        + g(rect(260, 91, 12, 21, "#fff", 5), () => "translate(" + (-86 * f(1.5, 3.5)) + " 0)");
      scene += text(171, 171, () => t > 4 ? "Blue to teal" : "Sample blue", 13);
      route = [[0,70,96],[1,224,31,1],[1.5,266,101,1],[3.5,180,101,1],[5,72,98],[7,260,150]];
    };
    features["photo-workbench"] = () => {
      scene = rect(14, 6, 318, 140, "#162c3d", 6) + rect(32, 20, 168, 110, "#8bbadb", 2)
        + rect(32, 84, 168, 46, "#31836c", 0) + rect(146, 31, 27, 27, "#ffd459", 14)
        + g(rect(32, 20, 168, 110, "#e69b43", 0), () => "translate(0 0)", () => f(3,4)*.35)
        + g(rect(41, 28, 150, 94, "none", 0, "#fff"), () => "translate(116 75) scale(" + (1-.28*f(.5,2)) + ") translate(-116 -75)")
        + text(261, 42, "100 TOOLS", 12, "#fff");
      ["Crop", "Color", "Export"].forEach((s,i) => {
        scene += rect(219, 51 + i * 25, 84, 21, "#20745e", 3) + text(261, 66 + i * 25, s, 11, "#fff");
      });
      scene += text(171,171,() => t > 4.5 ? "JPEG · 250 KB" : "Photo Workbench",13);
      route = [[0,191,122],[2,170,109,1],[3,260,87,1],[5,259,110,1],[7,260,150]];
    };
    features["before-after-slider"] = () => {
      const reveal = 20 + 300 * (.5 - .45 * Math.cos(t * 1.65));
      scene = rect(20, 8, 300, 134, "#68bade", 4)
        + rect(20, 91, 300, 51, "#168764", 0)
        + rect(226, 32, 37, 37, "#ffd163", 20)
        + g(rect(20, 8, 300, 134, "#bbc5ce", 4) + rect(20, 91, 300, 51, "#7e8e98", 0),
          () => "translate(20 0) scale(" + ((reveal - 20) / 300) + " 1) translate(-20 0)")
        + rect(reveal, 8, 2, 134, "#ffffff", 0)
        + rect(reveal-12, 59, 26, 26, "#193548", 13)
        + text(reveal+1, 77, "↔", 14, "#ffffff")
        + text(171, 171, () => t > 5 ? "Share comparison" : "Before  /  After", 13);
      route = [[0,42,75],[1.9,303,75,1],[3.8,37,75,1],[5.7,303,75,1],[7,171,168]];
    };
    features["social-image-resizer"] = () => {
      scene = rect(10, 6, 326, 139, "#e7eff5", 6);
      [[29, 97, 97], [138, 62, 109], [213, 106, 62]].forEach(([x, w, h], i) => {
        const y = 74-h/2;
        const photo = rect(x, y, w, h, "#6ab6da", 3)
          + rect(x+w/2-11, y+h*.32-11, 22, 22, "#ffe691", 12)
          + rect(x, y+h*.61, w, h*.39, "#177963", 0);
        scene += g(photo, () => "translate(0 " + 14*(1-f(i*.7,i*.7+.6)) + ")", () => f(i*.7,i*.7+.6));
      });
      scene += text(172, 170, () => t>4 ? "Download ZIP" : "One photo · 32 sizes", 13);
      route = [[0,40,112],[1,74,53,1],[2,169,54],[3,261,71,1],[5,165,168,1],[7,280,112]];
    };
    features["photo-collage-maker"] = () => {
      scene = rect(31, 3, 280, 143, "#edf2f6", 6);
      const wide = 130 + 22 * Math.sin(t * 1.2);
      [[38,10,wide,129],[44+wide,10,260-wide,61],[44+wide,77,260-wide,62]].forEach(([x,y,w,h],i) => {
        const tile = rect(x,y,w,h,["#62aed1","#efb48d","#8a91be"][i],3)
          + rect(x+w*.68,y+h*.19,16,16,"#fff2c2",9)
          + rect(x,y+h*.65,w,h*.35,["#237258","#975550","#404d75"][i],1);
        scene += g(tile, () => "translate(0 "+20*(1-f(i*.6,i*.6+.5))+")", () => f(i*.6,i*.6+.5));
      });
      scene += text(171,170,()=>t>4?"Save collage":"Auto layout",13);
      route = [[0,23,98],[1,100,58,1],[2,250,28],[3,250,93],[4,137,53,1],[6,175,167,1]];
    };
    features["photo-to-gif"] = () => {
      const frame = Math.floor(t*3) % 6;
      scene = rect(51, 2, 242, 109, "#b4daf0", 6)
        + rect(51,78,242,33,"#2a8573",3)
        + rect(80+frame*30,50-32*Math.sin(frame*Math.PI/5),26,26,"#e65a34",13);
      for(let i=0;i<6;i++){
        const x=51+41*i;
        scene += rect(x,118,37,26,i===frame?"#005d4d":"#deedf6",4)
          + rect(x+5+i*4,130-8*Math.sin(i*Math.PI/5),7,7,"#ef7242",4);
      }
      scene += text(171,170,()=>t>4?"Export GIF":"Adjust frame timing",13);
      route = [[0,23,98],[1,85,128,1],[2,150,138],[3,215,134],[4,263,132,1],[6,175,167,1]];
    };
    features["gallery-wall-planner"] = () => {
      scene = rect(22,2,298,149,"#e0e7e8",5)+rect(70,118,204,30,"#886348",2)
        + rect(65,114,214,6,"#674931",1);
      for(let i=0;i<3;i++){
        const x=72+i*69;
        const art=rect(x,23,62,78,"#253441",1)+rect(x+3,26,56,72,white,0)
          +rect(x+8,31,46,62,["#72adce","#c48667","#678978"][i],0)
          +rect(x+21,47,20,20,"#ffe594",10);
        scene+=g(art,()=>"translate(0 "+(1-f(.4+i*.7,1.4+i*.7))*18+")",()=>f(.4+i*.7,1.4+i*.7));
      }
      scene+=text(171,171,()=>t>4?"Save room mockup":"Arrange your prints",13);
      route=[[0,25,105],[1,93,45,1],[2,161,58,1],[3,229,51,1],[5,172,167,1]];
    };
    features["ai-depth-type"] = () => {
      scene=rect(20,4,304,138,"#88b9d2",5)
        +rect(237,17,40,40,"#ffdc8d",20)
        +path("M20 98 L75 48 121 90 173 44 244 103 292 63 324 93 V142 H20 Z","none",0,"#527497")
        +g(text(172,60,"ALPINE",52,"#fff","middle",900),()=>"translate(0 "+(22+22*Math.sin(t*1.35))+")")
        +path("M20 120 L83 82 125 105 222 55 324 122 V142 H20 Z","none",0,"#173d54")
        +text(172,132,"MORAINE LAKE",10,"#fff")
        +text(172,170,()=>t>4?"Export poster":"AI foreground mask",13);
      route=[[0,64,102],[1,99,43,1],[2,173,52],[3,172,83,1],[4,174,48,1],[6,172,168,1]];
    };
    features["ai-shadow-studio"] = () => {
      scene=rect(20,4,304,138,"#d0e7ed",5)
        +g(rect(0,-15,110,30,"#658793",14),()=>"translate(171 112) skewX("+(-54+22*Math.sin(t*1.2))+") scale("+(0.7+.23*Math.cos(t))+" 1)",()=>.63)
        +rect(102,110,119,9,"#7a99a5",5)
        +rect(138,34,47,20,"#182c3c",4)
        +rect(105,46,113,67,"#253b50",7)
        +rect(105,46,113,15,"#677f8d",4)
        +rect(135,51,54,54,"#beced3",27)
        +rect(139,55,46,46,"#0f2038",23)
        +rect(145,61,34,34,"#1d5563",17)
        +rect(150,65,10,10,"#c3eeff",5)
        +text(172,170,()=>t>4?"Save PNG layers":"Adjust the cast shadow",13);
      route=[[0,72,94],[1,155,72,1],[2,245,120],[3,274,101,1],[4,231,120,1],[6,172,168,1]];
    };
    features["ai-pop-out"] = () => {
      const slide=()=>12*Math.sin(t*1.5);
      scene=rect(20,4,304,138,"#d9ebe8",6)
        +g(rect(80,23,163,113,"#8598a1",4)
          +rect(77,18,163,113,"#fff",4)
          +rect(85,26,147,97,"#57959a",2)
          +path("M85 105 L130 52 154 83 182 61 232 108 V123 H85 Z","#215360",0,"#215360"),
          ()=>"rotate("+slide()+" 165 74)")
        +g(path("M180 69 Q200 8 246 24 Q251 62 190 74 Q242 57 235 104 Q203 114 180 69","#562f24",3,"#ff9e38")
          +path("M180 69 Q147 20 119 36 Q126 70 177 75 Q135 77 160 109 Q183 100 180 69","#562f24",3,"#f3b14d")
          +path("M190 60 L167 88","#472f2d",6),
          ()=>"translate("+(27+slide())+" -6)")
        +text(172,170,()=>t>4?"Export PNG layers":"AI subject mask",13);
      route=[[0,68,82],[1,192,37,1],[2,181,64],[3,231,88,1],[4,174,107,1],[6,172,168,1]];
    };
    features["ai-sticker-maker"] = () => {
      const sticker=()=>rect(-42,-24,84,55,"#fff",10)
        +rect(-16,-34,32,14,"#fff",4)
        +rect(-36,-19,72,45,"#18364c",5)
        +rect(-12,-29,24,11,"#18364c",4)
        +rect(-18,-16,36,36,"#b9d9db",18)
        +rect(-14,-12,28,28,"#126968",14)
        +rect(-8,-7,8,8,"white",4);
      scene=rect(16,4,312,142,"#ddedea",6)
        +rect(196,12,107,124,"#fff",3)
        +g(sticker(),()=>"translate("+(90+11*Math.sin(t*2))+" 71) rotate("+(8*Math.sin(t*2))+") scale(1.45)");
      for(let i=0;i<6;i++){
        scene+=g(sticker(),()=>at(224+50*(i%2),36+38*Math.floor(i/2),.53,-5),()=>t===0?1:Math.min(1,Math.max(0,(t-1.4-i*.38)*4)));
      }
      scene+=text(172,170,()=>t>4?"Print a sticker sheet":"Local AI cutout",13);
      route=[[0,65,76],[1,120,46,1],[2,222,38,1],[3,270,76,1],[4,268,105,1],[6,172,168,1]];
    };
    features["static-site-checker"] = () => {
      scene=rect(14,10,301,125,"#ecf2f8",5)+rect(14,10,301,30,ink,5)
        +text(29,30,"portfolio.zip",13,white,"start")
        +text(297,30,()=>Math.min(100,Math.round(t*29))+"%",12,"#89f5db","end")
        +["index.html","images/coast.jpg","about.html"].map((name,i)=>
          text(29,64+28*i,name,12,ink,"start")+
          text(298,64+28*i,()=>t<.7+i?"Checking":i===1&&t<4?"Missing":"Found",12,i===1?"#96511a":teal,"end")
        ).join("")
        +g(rect(14,135,301,3,teal,1),()=>at(0,0,Math.min(1,t/3)))
        +text(165,161,()=>t<2?"Check local links":t<4?"Locate missing files":"Export sitemap.xml",13);
      route=[[0,48,30],[1,181,27],[2,244,85,1],[3,94,89],[4.2,236,89,1],[6,181,157,1]];
    };
    features["mail-server"] = () => {
      const envelope=rect(-19,-13,38,26,"#ffffff",4)+path("M-17 -10 L0 2 L17 -10","#05735d",2,"none");
      scene=rect(21,15,288,119,"#eaf3f7",8)
        +path("M53 75H278","#7197a8",2,"none")
        +rect(35,53,49,44,"#31546a",6)+rect(246,53,49,44,"#31546a",6)
        +rect(128,32,74,86,"#006c55",8)
        +[0,1,2].map(i=>rect(139,45+i*23,52,14,"#dff7ee",2)+rect(146,50+i*23,8,4,"#008167",2)).join("")
        +g(envelope,()=>at(59+211*Math.min(1,Math.max(0,(t-1)/3.5)),75-17*Math.sin(Math.PI*Math.min(1,Math.max(0,(t-1)/3.5))),1))
        +text(165,159,()=>t<1.5?"Set up a mailbox":t<3.5?"Test SMTP delivery":"Check the IMAP inbox",13);
      route=[[0,84,118],[1,57,81,1],[2,131,89],[3,181,57],[4,266,82,1],[6,192,154,1]];
    };
    features["dmarc-analyzer"] = () => {
      const bars=[172,140,107];
      scene=rect(25,9,280,127,"#edf4f7",6)+rect(40,21,250,104,"#ffffff",4)
        +bars.map((width,i)=>rect(93,37+i*32,180,10,"#dee8ee",3)
          +text(66,46+i*32,["DMARC","DKIM","SPF"][i],10)
          +g(rect(0,0,width,10,["#00745c","#2868a2","#477491"][i],3),()=>"translate(93 "+(37+i*32)+") scale("+Math.min(1,Math.max(.01,(t-i*.55)*.9))+" 1)")).join("")
        +text(165,158,()=>t<2?"Read mail reports":t<4?"Compare alignment":"Review failed sources",13);
      route=[[0,53,43],[1,101,41,1],[2,219,69],[3,190,105,1],[5,269,42,1],[6,168,151,1]];
    };
    features["email-signature-maker"] = () => {
      scene=rect(26,9,278,130,"#ebf1f6",7)+rect(39,19,252,108,"#fff",5)
       +rect(52,29,99,5,"#d5dfe9",2)+rect(52,41,210,4,"#dee6ee",2)
       +g(rect(54,63,46,46,"#166456",4)+text(77,92,"ME",14,"#ffffff"),()=>at(0,0,Math.min(1,t*2)))
       +rect(113,59,2,55,"#166456",0)
       +[98,126,114,76].map((w,i)=>g(rect(0,0,w,i===0?7:4,i===0?"#193249":i===1?"#166456":"#7991a4",2),()=>"translate(128 "+(62+i*13)+") scale("+Math.min(1,Math.max(.001,t*1.2-i*.45))+" 1)")).join("")
       +g(rect(125,102,82,15,"#166456",3)+text(166,113,"Book a call",10,"#ffffff"),()=>at(0,0,t>3?1:0))
       +text(165,158,()=>t<2?"Add your details":t<4?"Style your signature":"Copy into email",13);
      route=[[0,50,110],[1,79,82,1],[2,150,61],[3,171,110,1],[4,232,62],[6,221,152,1]];
    };
    features["eml-viewer"] = () => {
      scene=rect(20,10,290,127,"#e8eef3",7)+rect(111,19,190,109,"#fff",4)
        +[0,1,2].map(i=>rect(28,19+i*37,76,32,i===1&&t>1?"#126958":"#fff",4)+rect(35,28+i*37,40,4,i===1&&t>1?"#fff":"#567085",2)+rect(35,37+i*37,61,3,"#b0c4cf",1)).join("")
        +g(rect(122,30,19,19,"#197563",10)+rect(149,32,64,6,"#22384b",3)+rect(149,42,89,3,"#c6d8df",1)
        +[158,116,146].map((w,i)=>rect(123,61+i*10,w,4,"#abc0ce",1)).join("")
        +rect(123,96,80,22,"#e0f3ef",4)+text(163,111,"Brief.pdf",11,"#14604e"),()=>at(0,0,t>1?1:0))
        +g(rect(117,24,176,95,"#fff",4)+[0,1,2,3].map(i=>rect(126,33+i*21,37,6,"#176558",2)+rect(174,33+i*21,108-i*8,6,"#c3d3df",2)).join(""),()=>at(0,0,t>2.7&&t<4?1:0))
        +g(rect(214,96,74,22,"#125f51",4)+text(251,111,"Saved",11,"#fff"),()=>at(0,0,t>5?1:0))
        +text(165,158,()=>t<1?"Open saved emails":t<2.7?"Read without remote images":t<4?"Inspect headers":"Extract attachments",13);
      route=[[0,60,112],[1,63,74,1],[2,159,61],[2.7,212,42,1],[4,245,79],[5,165,109,1],[6,251,110]];
    };
    features["calendar-event-maker"] = () => {
      scene=rect(24,12,164,125,"#eef3f8",7)+rect(24,12,164,26,"#18564e",5)+text(106,30,"December",13,"#fff")
       +Array.from({length:28},(_,i)=>{const x=38+(i%7)*22,y=54+22*Math.floor(i/7),on=i%7===3;
        return rect(x-9,y-12,19,18,"#fff",3)+text(x,y+1,""+(i+1),10,"#284255")+(on?g(rect(x-9,y-12,19,18,"#08705b",3)+text(x,y+1,""+(i+1),10,"#fff"),()=>at(0,0,t>(i===3?1:2.8+i/20)?1:0)):"")}).join("")
       +g(rect(197,17,115,73,"#e7f3f0",6)+text(254,38,"Studio shoot",13)+text(254,59,"London   09:00",11)+text(254,76,"Dhaka   15:00",11),()=>at(0,0,t>1.25?1:0))
       +g(rect(197,99,115,30,"#18564e",4)+text(254,119,"Save .ics",13,"#fff"),()=>at(0,0,t>4?1:0))
       +text(165,158,()=>t<1?"Choose a date":t<3?"Check local times":t<4.5?"Repeat weekly":"Export your schedule",13);
      route=[[0,46,110],[1,104,54,1],[2,258,59],[3,104,74,1],[4,104,118],[5,255,118,1],[6,288,130]];
    };
    features["contact-converter"] = () => {
      scene=rect(18,15,116,118,"#ecf2f6",6)+rect(18,15,116,24,"#194054",5)+text(76,31,"Contacts.csv",11,"#fff")
       +[0,1,2,3].map(i=>rect(27,48+i*21,35,10,i===0||i===2?"#419b86":"#a0afbc",3)+rect(69,48+i*21,54,10,"#bacbd6",3)).join("")
       +g(rect(146,73,23,3,"#15806a",1)+path("M163 68l7 7-7 7","#15806a",2),()=>at(0,0,t>1?1:0))
       +[0,1].map(i=>g(rect(184,33,128,53,"#e1f3ee",6)+rect(194,44,30,30,"#207560",15)+text(209,63,"AK",11,"#fff")+rect(232,47,64,6,"#203a51",3)+rect(232,61,51,4,"#79958c",2),()=>at(0,i*Math.max(0,54-Math.max(0,t-2.6)*50),t>1.3+i*.6?1:0))).join("")
       +g(rect(194,99,108,27,"#146757",4)+text(248,117,"Save .vcf",12,"#fff"),()=>at(0,0,t>4?1:0))
       +text(165,158,()=>t<1?"Open your spreadsheet":t<2.7?"Match contact fields":t<4?"Review duplicates":"Save your contacts",13);
      route=[[0,92,82],[1,49,55,1],[2,204,58],[3,202,111,1],[4,241,61],[5,245,115,1],[6,291,119]];
    };
    features["label-maker"] = () => {
      scene=rect(28,21,102,105,"#edf2f6",7)+rect(37,30,84,22,"#15594e",4)+text(79,45,"Names.csv",11,"#fff")
       +[0,1,2,3].map(i=>rect(39,62+15*i,65-i*6,5,"#93aabd",2)).join("")
       +rect(149,7,147,134,"#e4ebf0",5)+rect(152,10,141,128,"#fff",3)
       +Array.from({length:12},(_,i)=>g(rect(0,0,40,26,"#e1f3ee",2)+rect(4,5,27,4,"#19544d",1)+rect(4,13,32,2,"#759f99",1)+rect(4,18,24,2,"#759f99",1),()=>at(158+i%3*44,16+Math.floor(i/3)*30,t>.65+i*.2&&(i!==0||t<3.6)?1:0))).join("")
       +g(rect(35,87,87,28,"#12624f",4)+text(78,105,"Save PDF",12,"#fff"),()=>at(0,0,t>4?1:0))
       +text(165,158,()=>t<1?"Choose a list":t<3?"Fill a sheet":t<4.3?"Skip used labels":"Print at actual size",13);
      route=[[0,93,94],[.7,80,41,1],[2,233,54],[3,257,116],[3.6,173,27,1],[5,75,101,1],[6,126,113]];
    };
    features["invoice-maker"] = () => {
      scene=rect(41,4,248,138,"#e6edf3",6)+rect(54,10,222,126,"#fff",3)
       +rect(65,19,22,22,"#176752",4)+text(76,34,"N",12,"#fff")+text(229,35,()=>t<2?"QUOTE":"INVOICE",12,"#183343")
       +g(rect(94,21,59,6,"#234055",2)+rect(94,32,84,4,"#96abbc",1),()=>at(0,0,t>.5?1:0))
       +[0,1,2].map(i=>g(rect(67,52+i*14,111-i*16,6,"#d4e0e9",2)+text(238,58+i*14,["450.00","125.00","75.00"][i],10),()=>at(0,0,t>1+i*.7?1:0))).join("")
       +g(rect(153,97,110,25,"#e1f3ee",3)+text(208,114,"USD 650.00",13,"#116451"),()=>at(0,0,t>3?1:0))
       +g(rect(67,97,72,25,"#12624f",4)+text(103,114,"PDF",12,"#fff"),()=>at(0,0,t>4?1:0))
       +text(165,158,()=>t<1?"Enter client details":t<3?"Add line items":t<4?"Check the balance":"Download the invoice",13);
      route=[[0,54,50],[.6,127,29,1],[1.5,138,52],[2.6,149,84,1],[3.5,219,110],[5,101,107,1],[6,160,120]];
    };
    features["time-tracker"] = () => {
      scene=rect(22,10,286,128,"#ecf2f6",7)+rect(32,19,266,47,"#163347",5)
       +text(105,48,()=>"0"+Math.min(2,Math.floor(t*.75))+":"+String(Math.floor(Math.min(3,t)*45)%60).padStart(2,"0")+":00",18,"#fff")
       +rect(213,28,74,29,"#88e3cf",4)+text(250,47,()=>t<.8?"Start":t<3?"Stop":"Saved",12,"#133b36")
       +[28,44,20,36,49,16,9].map((h,i)=>g(rect(0,-h,21,h,i===4?"#106d59":"#86b9ae",3),()=>at(41+i*35,126,Math.min(1,Math.max(0,(t-1-i*.35)*2))))).join("")
       +g(rect(162,77,128,43,"#fff",4)+text(226,103,"Draft invoice",13,"#16534b"),()=>at(0,0,t>4.3?1:0))
       +text(165,158,()=>t<1?"Start the timer":t<3?"Track billable work":t<4.4?"Review the week":"Export to Invoice Maker",13);
      route=[[0,119,88],[.8,245,42,1],[2,116,44],[3,253,42,1],[4,112,111],[5,217,103,1],[6,284,81]];
    };
    features["password-generator"] = () => {
      scene=rect(22,10,286,128,"#ecf2f6",7)+rect(32,19,266,47,"#163347",5)
       +text(165,49,()=>t<1.4?"Password":t<3.5?"•".repeat(Math.min(18,Math.floor((t-1.4)*15))):t<5?"Copied":"Cleared",17,"#fff")
       +rect(42,84,136,5,"#a0c7c6",2)+rect(42,84,40+Math.min(1,t)*64,5,"#006955",2)
       +rect(74+Math.min(1,t)*64,79,12,15,"#006955",3)
       +text(107,115,()=>12+Math.floor(Math.min(1,t)*12)+" characters",12,"#163347")
       +rect(190,78,98,40,"#006955",5)+text(239,103,()=>t<1.5?"Generate":t<4?"Copy":"Clear",13,"#fff")
       +text(165,158,()=>t<1?"Set length and rules":t<3?"Generate on device":t<4.7?"Copy your result":"Clear from the page",13);
      route=[[0,75,84],[1,144,84,1],[1.5,241,99,1],[2.5,165,45],[3.5,243,97,1],[5,237,100,1],[6,290,124]];
    };
    features["link-checker"] = () => {
      scene=rect(20,9,290,130,"#edf3f7",7)+rect(32,20,266,32,"#fff",4)
       +text(165,41,()=>"https://mail.example@other.test".slice(0,Math.ceil(t*28)),13,"#163347")
       +rect(32,61,266,62,"#143248",5)
       +text(165,82,()=>t<1.3?"Check address":"Browser hostname",12,"#a3ebdf")
       +text(165,107,()=>t<1.3?"Inspect":t<3.6?"other.test":"Domain mismatch",17,"#fff")
       +text(165,158,()=>t<1.3?"Paste a suspicious link":t<3.6?"Find the actual hostname":"Review before signing in",13);
      route=[[0,52,41],[1,259,37],[1.3,178,98,1],[3.5,175,82,1],[5,211,104],[6,240,86]];
    };
    features["email-header-analyzer"] = () => {
      scene=rect(20,9,290,130,"#edf3f7",7)+rect(32,20,266,32,"#143248",4)
       +text(165,41,()=>t<1?"Open message.eml":t<4?"From   studio.example":"Delivery timeline",13,"#fff")
       +["SPF","DKIM","DMARC"].map((label,i)=>g(rect(0,0,80,55,"#fff",4)+text(40,21,()=>t<4?label:"Hop "+(i+1),12,"#445461")+text(40,42,()=>t<1.3+i*.65?"—":t<4?i===2?"Fail":"Pass":["09:02","09:04","09:05"][i],13,i===2&&t<4?"#ae3225":"#09614b"),()=>at(35+90*i,64,1))).join("")
       +text(165,158,()=>t<1?"Read email headers":t<4?"Inspect reported checks":"Compare server times",13);
      route=[[0,50,38],[1,200,35,1],[2,74,94],[3,247,98,1],[4,196,32,1],[5,160,108],[6,271,105]];
    };
    features["teleprompter"] = () => {
      scene=rect(20,9,290,130,"#142b3e",7)+rect(27,47,276,26,"#244c5b",3)
       +["Before sunrise","Find the light","Set your focus","Frame the shot","Start recording","Hold it steady","That’s a wrap"].map((s,i)=>g(text(165,0,s,15,"#fff"),()=>at(0,36+i*28-t*13,1),()=>Math.max(0,1-Math.abs(36+i*28-t*13-65)/46))).join("")
       +rect(33,116,264,4,"#547086",2)+rect(33,116,()=>Math.min(t/10,1)*264,4,"#80e6ca",2)
       +text(165,158,()=>t<2?"Load your script":t<5?"Set your speaking speed":"Follow the reading guide",13);
      route=[[0,54,120],[1.2,82,118,1],[3,175,103],[5,206,120,1],[8,250,120],[10,296,121]];
    };
    features["audio-joiner"] = () => {
      scene=rect(20,9,290,130,"#142b3e",7)+text(87,32,"Audio timeline",12,"#fff")
       +repeat(3,j=>repeat(22,i=>{
         const h=6+Math.abs(Math.sin(i*3.4+j)*Math.cos(i*.58))*46;
         return rect(()=>39+i*4+j*(89-12*Math.min(1,t/4)),78-h/2,3,h,["#86efd1","#ffc98e","#abbcff"][j],1)
       }))
       +rect(()=>37+Math.min(1,t/7)*242,42,2,70,"#fff",1)
       +text(165,125,()=>t<3?"3 clips":t<6?"Crossfade · 500 ms":"One WAV file",12,"#fff")
       +text(165,158,()=>t<3?"Arrange clips":t<6?"Blend transitions":"Export the mix",13);
      route=[[0,30,88],[1,51,72,1],[3,120,80,1],[5,212,75,1],[7,260,118,1],[9,220,110]];
    };
    features["audio-trimmer"] = () => {
      scene=rect(20,9,290,130,"#142b3e",7)+text(76,33,"Voice track",12,"#fff")
       +repeat(64,i=>{const h=(i>16&&i<26||i>39&&i<48)?3:10+Math.abs(Math.sin(i*3.4)*Math.cos(i*.58))*55;
       return rect(38+i*4,77-h/2,2.5,h,i>16&&i<26||i>39&&i<48?"#fbbd75":"#86efd1",1)})
       +rect(()=>41+Math.min(1,t/6)*247,40,2,72,"#fff",1)
       +text(165,125,()=>t<3?"Original take":t<6?"2 pauses detected":"WAV ready",12,"#fff")
       +text(165,158,()=>t<3?"Select a take":t<6?"Shorten quiet gaps":"Listen and export",13);
      route=[[0,30,88],[1,51,72,1],[3,120,80,1],[5,212,75,1],[7,260,118,1],[9,220,110]];
    };
    features["local-ai-server"] = () => {
      scene=rect(12,9,306,127,ink,6)
        +text(28,32,"Local AI Server",14,white,"start")
        +text(300,32,()=>t<2?"Starting":"Local only",11,"#a5f1dc","end")
        +text(28,58,"Qwen2.5 · 1.5B",12,white,"start")
        +rect(28,68,270,5,"#456276",2)
        +Array.from({length:27},(_,i)=>g(rect(28+10*i,68,10,5,"#86e2c7",1),()=>at(0,0,t>i/12?1:0))).join("")
        +text(28,95,()=>t>2.6?"API key    ••••••••••••":"Downloading model",12,white,"start")
        +text(28,118,()=>t>4?"200 OK    Hello from your PC":"127.0.0.1:8787",12,"#b5f7e2","start")
        +text(165,162,()=>t<2?"Choose a model":t<4?"Create a key":"Send a local request",13);
      route=[[0,105,52],[1,200,66],[2.7,195,89,1],[4,250,115,1],[6,192,155,1]];
    };
    features["prompt-lab"] = () => {
      scene=rect(10,9,309,31,ink,5)+text(26,30,"Gallery note · 3 cases",13,white,"start")
        +[0,1].map((v)=>{
          const x=10+v*157;
          const line=v?"Download by Friday":"Your photos are ready";
          return rect(x,47,151,90,"#eff4f9",5)+text(x+12,68,"Prompt "+(v?"B":"A"),13,ink,"start")
            +text(x+12,92,()=>line.slice(0,Math.max(0,Math.floor((t-v)*12))),11,ink,"start")
            +g(text(x+12,119,v?"3 / 3 passed":"1 / 3 passed",12,v?teal:"#a74720","start"),()=>at(0,0,t>3+v*.45?1:0));
        }).join("")
        +text(165,162,()=>t<2?"Compare two prompts":t<4?"Check the replies":"Export results CSV",13);
      route=[[0,67,22],[1,64,58],[2,222,58],[3,70,114,1],[4,225,114,1],[6,190,158,1]];
    };
    features["web-playground"] = () => {
      const html="<h1>Hello</h1>", style="color: teal", js="showSite()";
      scene=rect(10,14,154,120,ink,4)+rect(169,14,150,120,"#e8eff6",4)
        +text(21,44,()=>html.slice(0,Math.floor(t*13)),13,"#8ce5d8","start")
        +text(21,78,()=>style.slice(0,Math.max(0,Math.floor((t-1)*10))),13,"#ffcf70","start")
        +text(21,109,()=>js.slice(0,Math.max(0,Math.floor((t-2.3)*10))),13,white,"start")
        +g(text(244,61,"Hello",23,teal),()=>at(0,0,t<1?0:1))
        +g(rect(202,80,84,30,teal,4)+text(244,100,"Explore",12,white),()=>at(0,0,t<3?0:1))
        +text(165,161,()=>t<4?"Live web preview":"Download site ZIP",13);
      route=[[0,33,43],[1,122,44],[2,122,79],[3,117,109],[4,244,94,1],[6,165,162,1]];
    };
    features["ai-transcriber"] = () => {
      const phrase="Bring your camera at nine.";
      const bars=Array.from({length:49},(_,i)=>{
        const h=8+Math.abs(Math.sin(i*.43)*Math.cos(i*2.1))*43;
        return rect(32+i*5.5,44-h/2,3,h,"#72e1c6",1);
      }).join("");
      scene=rect(21,7,288,74,ink,5)+bars
        +g(rect(-1,0,2,64,"#ffdb82",1),()=>at(33+Math.min(264,t*63),12,1))
        +rect(21,89,288,45,"#eef5f9",5)
        +text(165,116,()=>phrase.slice(0,Math.max(0,Math.floor((t-.55)*7))),14,ink)
        +text(165,161,()=>t<4?"Whisper · Local AI":"Export TXT · SRT · VTT",13,teal);
      route=[[0,40,58],[1,92,50,1],[2,155,42],[3,211,49],[4,209,110,1],[6,162,158,1]];
    };
    features["local-ai-chat"] = () => {
      const query="What is 15% of 240?", reply="15% of 240 = 36";
      scene=rect(28,6,276,133,"#f2f6fa",6)
        +rect(42,17,8,8,teal,4)+text(59,25,"On this device",11,teal,"start")
        +rect(106,36,186,36,"#193449",9)
        +text(199,59,()=>query.slice(0,Math.floor(t*13)),13,white)
        +rect(42,82,174,36,white,9)
        +text(129,105,()=>t<2?"…":reply.slice(0,Math.floor((t-2)*11)),14,teal)
        +text(165,163,()=>t<3?"Ask a question":"Local calculator",13);
      route=[[0,52,22],[1,196,54,1],[2,278,62,1],[3,131,101],[5,211,107,1],[6,166,163,1]];
    };
    features["subtitle-studio"] = () => {
      const sun=rect(-13,-13,26,26,"#ffdb82",13);
      scene=rect(40,6,250,112,"#91d4e6",4)
        +g(sun,()=>at(200+t*6,62-6*t,1))
        +'<path d="M40 75L112 26L164 71L188 52L290 88V118H40Z" fill="#285361"/>'
        +rect(40,84,250,34,"#397f96",0)
        +rect(75,80,180,26,"#102131",2)
        +text(165,98,()=>t<2?"At first light":t<4?"the lake is still.":"A new day begins.",14,"#fff")
        +rect(40,124,80,14,"#1b826a",2)+rect(124,124,80,14,"#2974a5",2)+rect(208,124,82,14,"#1b826a",2)
        +g(rect(-1,0,3,24,"#182432",1),()=>at(40+Math.min(250,t*42),119,1))
        +text(165,163,()=>t>4?"SRT · WebVTT · Video":"Sync subtitles",13);
      route=[[0,52,131],[2,122,131,1],[3,165,95],[4,209,131,1],[6,169,161,1]];
    };
    features["video-reframe"] = () => {
      const x=()=>64+118*(.5-.5*Math.cos(t*1.05));
      const balloon=rect(-12,-15,24,25,"#fa5630",12)+rect(-5,-15,10,25,"#ffc04e",5)+rect(-4,12,8,6,"#663e27",1);
      const hills='<path d="M12 112L68 58L138 102L176 70L231 112V127H12Z" fill="#285361"/>';
      scene=rect(12,9,219,118,"#91d4e6",3)+hills
        +g(balloon,()=>at(x(),50,1))
        +g('<rect x="-30" y="10" width="60" height="116" stroke="#fff" stroke-width="3" fill="none" />',()=>at(x(),0,1))
        +rect(250,9,70,118,"#91d4e6",3)
        +'<path d="M250 98 L280 69 L320 101 V127 H250Z" fill="#285361"/>'
        +g(balloon,()=>at(285,50,1))
        +text(170,163,()=>t>3?"Export vertical video":"Follow the subject",13);
      route=[[0,67,75],[1,90,62,1],[2,143,64,1],[3,184,54,1],[4,282,85,1],[6,165,161,1]];
    };
    features["cinemagraph-maker"] = () => {
      scene=rect(30,6,282,135,"#183539",9)
        +rect(58,11,124,124,"#97acb2",62)
        +rect(62,15,116,116,"#091522",58)
        +rect(93,46,54,54,"#ff6838",27)
        +rect(117,70,6,6,"#fefbf1",3)
        +rect(219,33,56,22,"#101924",4)
        +rect(231,82,32,32,"#c2d2cd",16)
        +'<path d="M198 28 L188 83 L160 99" stroke="#c0cbcc" stroke-width="5" fill="none" />';
      const theta=()=>t<1?t*3:t<2.6?3:3+(t-2.6)*3;
      scene+=g(rect(-5,-5,10,10,"#ffd478",5),()=>at(120+17*Math.cos(theta()),73+17*Math.sin(theta()),1))
        +g(rect(93,46,54,54,"#36ebbe",27),()=>at(0,0,1),()=>t>1.6&&t<2.6?.65:0);
      for(let i=0;i<8;i++)scene+=g(rect(224+i*6,38,4,12,"#54ecb7",1),()=>at(0,0,1),()=>i<(t<1?5+Math.sin(8*t)*3:6)?1:.2);
      scene+=text(172,167,()=>t>2.6?"Loop only the record":"Paint where motion stays",13);
      route=[[0,237,104],[1,178,81,1],[2,103,57,1],[2.6,128,93,1],[4,205,129],[6,172,165,1]];
    };
    features["video-long-exposure"] = () => {
      scene=rect(19,5,306,134,"#112942",7)+rect(236,15,21,21,"#fff1c1",11);
      for(let j=0;j<16;j++){
        const y=33+19*Math.sin(j*4.95);
        scene+=rect(23+j*18.8,y,17,78-y,"#071525",1);
        for(let k=0;k<3;k++)scene+=rect(26+j*18.8,y+5+k*6,6,2,"#efc57c",0);
      }
      for(let j=0;j<5;j++){
        const x=61+j*59;
        const d="M165 72 Q237 84 161 93 T"+x+" 134";
        scene+=g('<path d="'+d+'" fill="none" stroke="'+(j<2?"#ff684e":"#93efff")+'" stroke-width="3" pathLength="100" stroke-dasharray="100 100" stroke-linecap="round"/>',()=>at(0,0,1),()=>1);
      }
      for(let j=0;j<15;j++){
        scene+=g(rect(22,72+j*4.2,300,4.4,"#112942",0),()=>at(0,0,1),()=>t===0||t>1+.14*j?0:1);
      }
      scene+=text(172,167,()=>t>3.5?"Export a still":"Blend light trails",13);
      route=[[0,78,160],[1,151,74,1],[2,180,93],[3,243,126,1],[5,178,162,1]];
    };
    features["frame-extractor"] = () => {
      const still = i => rect(0,0,108,58,"#8ad4dd",2)
        +rect(15+i*11,10,17,17,"#fff2b0",9)
        +'<path d="M0 45 L31 19 L70 50 L90 31 L108 47 V58 H0Z" fill="#1d5769"/>'
        +'<path d="M0 53 L55 32 L108 56 V58 H0Z" fill="#163149"/>';
      scene=rect(14,5,316,139,"#122336",7)
        +g(still(3),()=>at(89,13,1.54))
        +text(172,169,()=>t>3.8?"Save full-resolution PNG":"Choose a frame",13);
      for(let i=0;i<5;i++){
        scene+=g(still(i),()=>at(39+i*54,109,.46));
      }
      const frame=()=>t===0?3:Math.min(3,Math.floor(t*1.2));
      scene+=g(rect(0,0,50,3,"#62f6ba",1),()=>at(39+frame()*54,138,1));
      for(let i=0;i<3;i++){
        scene+=g(still(i),()=>at(89,13,1.54),()=>frame()===i?1:0);
      }
      scene+=g(rect(0,0,53,23,"#fafafa",4)+text(26,15,"PNG",11),()=>at(258,18,1),()=>t>3.8?1:0);
      route=[[0,60,119],[1,119,119,1],[2,171,119,1],[3,223,119,1],[4,280,28,1],[6,172,165,1]];
    };
    features["cut-atlas"] = () => {
      const shots = ["#537e91","#d78750","#325065","#257566","#b35b41"];
      const frame = i => rect(0,0,86,45,shots[i],2)
        +rect(47-i*6,6,13,13,"#ffda95",7)
        +'<path d="M0 37 L28 16 L54 34 L70 22 L86 35 V45 H0Z" fill="#172837"/>';
      scene=rect(14,5,316,139,"#122336",7);
      for(let i=0;i<3;i++){
        scene+=g(frame(i),()=>at(32+i*97,19,1))
          +text(75+i*97,78,"SHOT 0"+(i+1),9,"#ffffff");
      }
      for(let i=0;i<50;i++){
        scene+=rect(32+i*5.6,93,5.7,31,shots[Math.floor(i/10)],0);
      }
      for(let i=1;i<5;i++){
        scene+=g(rect(32+i*56,88,2,41,"white",0),()=>at(0,0,1),()=>t===0||t>i*.68?1:0);
      }
      scene+=g(rect(0,86,3,46,"#ffe586",0),()=>at(32+(t*58)%278,0,1))
        +text(172,170,()=>t>3?"Export the storyboard":"Find the cuts",13);
      route=[[0,63,37],[1,101,112,1],[2,153,112,1],[3,164,42,1],[4,248,44,1],[6,172,168,1]];
    };
    features["paint-by-numbers"] = () => {
      const colors=["#8ad8e8","#ffb946","#137365","#37a983","#e88943"];
      const shape=(path,i,x,y)=>'<path d="'+path+'" fill="white" stroke="#56768c"/>'
        +text(x,y,String(i+1),10)
        +g('<path d="'+path+'" fill="'+colors[i]+'"/>',()=>at(0,0,1),()=>t===0&&i<3?1:Math.min(1,Math.max(0,(t-1-i*.62)*5)));
      scene=rect(16,4,312,138,"#ebf1f6",7)+rect(37,9,196,127,"white",4)
        +shape("M44 16H226V87L159 46L86 92L44 76Z",0,86,44)
        +shape("M132 40a14 14 0 1 0-28 0a14 14 0 1 0 28 0",1,118,43)
        +shape("M86 92L159 46L226 87V109Z",2,164,77)
        +shape("M44 76L86 92L226 109V129H44Z",3,105,112)
        +shape("M44 129Q106 88 168 129Z",4,112,122);
      colors.forEach((c,i)=>{scene+=rect(253,13+i*24,45,19,c,4)});
      scene+=text(172,170,()=>t>4?"Print the kit":"Paint by number",13);
      route=[[0,83,50],[1,275,22,1],[2,118,43,1],[3,162,77,1],[4,92,101,1],[6,172,168,1]];
    };
    features["string-art"] = () => {
      scene = rect(20, 4, 304, 138, "#edf3f7", 6);
      const pin = i => [172 + 62*Math.sin(i*Math.PI/24), 73 - 62*Math.cos(i*Math.PI/24)];
      for (let i=0; i<48; i++) {
        const [x,y]=pin(i), [u,v]=pin(i*2+1);
        scene += rect(x-1.45,y-1.45,2.9,2.9,"#126555",1.45);
        scene += g(rect(0,-.46,Math.hypot(u-x,v-y),.92,"#153a5d",0),
          ()=>at(x,y,1,Math.atan2(v-y,u-x)*180/Math.PI),
          ()=>t===0 ? .8:Math.max(0,Math.min(.8,t*13-i)));
      }
      scene += text(172,170,()=>t>4?"Print the pin layout":"One continuous thread",13);
      route=[[0,110,74],[1,172,11,1],[2,229,100,1],[3,119,43,1],[4,196,126,1],[6,172,168,1]];
    };
    features["name-mosaic"] = () => {
      let words="";
      const widths=[3,5,6,6,6,5,4,3,2,1];
      widths.forEach((n,y)=>{
        for(let x=-n;x<n;x++){
          if(y<2&&Math.abs(x+.5)<2-y)continue;
          words+=text((x+.5)*17,(y-4)*9,"MIA",7,y<3?"#ffd5c5":x<0?"#ff8484":"#ffa0a5");
        }
      });
      const zoom=()=>1+.34*Math.sin(t*1.4)**2;
      scene=rect(20,4,304,138,"#132639",5)
        +g(words,()=>at(172,70,zoom()))
        +text(172,170,()=>t>4?"Save the lettering as SVG":"A picture made of names",13);
      route=[[0,65,76],[1,120,46,1],[2,222,38,1],[3,270,76,1],[4,268,105,1],[6,172,168,1]];
    };
    features["ai-photo-relight"] = () => {
      scene=rect(20,4,304,138,"#172a45",5);
      const x=172+90*Math.sin(t*1.1);
      for(let j=0;j<16;j++){
        const y=25+j*7;
        const width=2*Math.sqrt(56*56-(y-77)*(y-77));
        const tint=Math.round(60+165*Math.max(0,1-Math.abs(y-56)/88));
        scene+=rect(172-width/2,y,width,7,"rgb("+tint+",122,98)",2);
      }
      scene+=rect(x-8,17,16,16,"#ffe8cb",8)
        +g(rect(144,44,40,44,"#ffe8cd",20),()=>"translate("+(x-154)*.31+" 0)",()=>.62)
        +text(170,170,()=>t>4?"Move the key light":"AI depth map",13);
      route=[[0,66,110],[1,235,26,1],[3,156,25],[4,87,25,1],[6,172,168,1]];
    };
    features["photo-proof-gallery"] = () => {
      scene = rect(18, 6, 310, 142, "#122633", 7) + text(34, 28, "CLIENT PROOFS", 11, white, "start");
      ["#9edce4", "#f7cf97", "#bbcfec"].forEach((sky, i) => {
        const x = 32 + i * 96;
        const mountain = i === 1 ? "#b76a3e" : "#376579";
        const art = rect(0, 0, 86, 68, sky, 3) +
          rect(52 - i * 12, 9, 14, 14, "#fff5ca", 7) +
          path("M0 50L26 " + (14 + i * 7) + "L55 45L68 32L86 47V68H0Z", "none", 0, mountain) +
          path("M0 58L40 45L86 61V68H0Z", "none", 0, "#244050") +
          g(text(43, 60, "PROOF", 9, white), null, () => f(1.6, 2.4)) +
          text(43, 88, "0" + (i + 1), 11, white);
        scene += g(art, "translate(" + x + " 42)", () => f(i * 0.4, i * 0.4 + 0.5));
        if (i !== 1) {
          const t = i ? 5 : 3.2;
          scene += g(rect(x + 58, 46, 24, 24, "#006c55", 12) +
            path("M" + (x + 64) + " 58l4 4 8-9", white, 2.5), null, () => f(t, t + 0.2));
        }
      });
      scene += label(40, 174, "Picks") + range(85, 170, 146, () => (f(3.2, 3.5) + f(5, 5.3)) / 2) +
        text(274, 174, () => Math.round(f(3.2, 3.5) + f(5, 5.3)) + " / 2");
      route = [[0, 70, 80], [1.8, 170, 106], [3.2, 101, 58, 1], [5, 294, 58, 1], [7, 266, 170, 1], [8.4, 258, 170]];
    };
    features["photo-carousel-splitter"] = () => {
      scene = rect(10, 4, 326, 148, "#132633", 7);
      const pieces = [
        "M0 88L42 36L83 66V116H0Z",
        "M0 66L46 10L83 55V116H0Z",
        "M0 55L24 26L83 66V116H0Z",
      ];
      pieces.forEach((d, i) => {
        const art = rect(0, 0, 83, 116, "#accfe8", 0) +
          (i === 2 ? rect(46, 10, 20, 20, "#fff5cf", 10) : "") +
          path(d, "none", 0, "#41627b") +
          rect(0, 85, 83, 31, "#32878a", 0) +
          g(text(42, 104, "0" + (i + 1), 12, white), null, () => f(2.6, 3.1));
        scene += g(art, () => {
          const x = 49 + i * 83 + (i - 1) * 10 * f(2, 3);
          const lift = f(3.3 + i, 3.7 + i) - f(4 + i, 4.4 + i);
          return "translate(" + x + " " + (22 - 12 * lift) + ")";
        });
      });
      scene += label(32, 174, "Slides") + range(84, 170, 147, () => f(2, 6)) + text(270, 174, "3 × 1");
      route = [[0, 68, 96], [2, 132, 80, 1], [2.7, 215, 80, 1], [3.5, 78, 98], [4.5, 172, 98], [5.5, 264, 98], [7.4, 266, 170, 1]];
    };
    features["photo-backup-verifier"] = () => {
      scene = rect(14, 4, 320, 146, "#132d3d", 7);
      ["CARD", "BACKUP"].forEach((word, side) => {
        const x = side ? 204 : 36;
        scene += text(x + 50, 26, word, 11, white);
        ["RAW", "JPG", "XMP"].forEach((file, i) => {
          if (i === 1 && side) return;
          const y = 38 + i * 35;
          const row = rect(x, y, 100, 26, "#f0f7fd", 4) +
            rect(x + 6, y + 5, 16, 16, ["#437bb6", "#cb7744", "#208675"][i], 2) +
            text(x + 59, y + 17, "01." + file, 11);
          scene += g(row, null, () => f(side * 0.7, side * 0.7 + 0.45));
        });
      });
      [0, 1, 2].forEach((i) => {
        const y = 51 + i * 35;
        const t = 1.7 + i * 1.4;
        scene += g(path("M140 " + y + "h60", "#64879c", 2) +
          rect(159, y - 11, 22, 22, i === 1 ? "#ffd594" : "#92f3d5", 11) +
          (i === 1 ? text(170, y + 5, "!", 14) : path("M164 " + y + "l4 4 8-9", "#125547", 2.5)),
          null, () => f(t, t + 0.35));
      });
      scene += g(text(254, 90, "Missing", 12, "#ffe0ac"), null, () => f(3.4, 4));
      scene += label(30, 174, "Checked") + range(97, 170, 135, () => f(1, 5)) +
        text(276, 174, () => Math.round(3 * f(1, 5)) + " / 3");
      route = [[0, 87, 23, 1], [1, 251, 23, 1], [2, 170, 50], [3.5, 170, 86], [5, 170, 122], [6.5, 265, 90, 1], [8, 266, 170, 1]];
    };
    features["white-balance"] = () => {
      const correction = () => f(2.3, 4.3);
      const landscape = (sky, hills, lake, gray) =>
        rect(36, 8, 276, 136, sky, 5) +
        rect(236, 21, 31, 31, "#fff4c9", 16) +
        path("M36 89L108 28L174 85L218 52L312 109V140H36Z", "none", 0, hills) +
        path("M36 100Q125 84 312 108V144H36Z", "none", 0, lake) +
        rect(60, 88, 55, 39, gray, 2, white);
      scene = landscape("#ffc579", "#8e624e", "#b79a73", "#cfaa79") +
        g(landscape("#91c2e9", "#405970", "#3691a0", "#ababab"), null, correction) +
        g(rect(75, 95, 24, 24, "none", 12, white) + path("M82 107h10M87 102v10", white, 1), null, () => f(1.2, 1.8)) +
        g(rect(202, 111, 99, 24, "#0e3543", 4) + text(251, 127, "20 photos", 11, white), null, () => f(5, 5.6)) +
        label(34, 174, "Warmth") + range(97, 170, 149, () => .83 - correction() * .47) +
        text(279, 174, () => Math.round(66 - correction() * 94) + "");
      route = [[0, 249, 54], [1.9, 87, 107, 1], [2.3, 87, 107, 1], [4.7, 149, 170], [6.3, 249, 123, 1], [8, 270, 122]];
    };
    features["black-and-white"] = () => {
      const hills = (sky, rock, shade, lake) =>
        rect(37, 5, 275, 141, sky, 5) +
        rect(230, 20, 33, 33, white, 17) +
        path("M37 84L116 22L174 87L205 53L312 108V141H37Z", "none", 0, rock) +
        path("M116 22L112 86L174 87ZM205 53L212 102L312 108Z", "none", 0, shade) +
        path("M37 86L151 84L312 108V145H37Z", "none", 0, lake);
      scene = hills("#a5d6e8", "#6d929a", "#375473", "#007962") +
        g(hills("#cdd2d5", "#666b6d", "#232526", "#3e4041"), null, () => f(1.2, 2.3)) +
        g(path("M37 86L151 84L312 108V145H37Z", "none", 0, "#889193"), null, () => f(3.5, 5)) +
        g(rect(0, 0, 34, 34, "none", 17, white), () => "translate(" + (52 + 184 * f(3, 5)) + " 95)", () => f(2.5, 3) - f(5, 5.5)) +
        g(rect(218, 112, 82, 24, "#162939", 4) + text(259, 128, "Print ZIP", 11, white), null, () => f(5.6, 6)) +
        label(36, 174, "Contrast") + range(100, 170, 135, () => .25 + .52 * f(1, 2.5)) +
        text(275, 174, () => "+" + Math.round(52 * f(1, 2.5)));
      route = [[0, 80, 76], [1.1, 151, 170, 1], [2.5, 205, 170], [3, 69, 112, 1], [5, 253, 112], [6.6, 260, 122, 1], [8, 261, 128]];
    };
    features["batch-photo-renamer"] = () => {
      scene = rect(18, 6, 310, 140, "#132d40", 7);
      ["CR3", "JPG", "XMP"].forEach((ext, i) => {
        const y = 20 + i * 41;
        scene += rect(32, y, 282, 32, "#ecf4f9", 3) + text(65, y + 21, ext, 12)
          + text(210, y + 21, () => f(2 + i, 2.4 + i) > .5 ? "Studio_0001." + ext : "IMG_0421." + ext, 13);
      });
      scene += label(38, 174, "Rename") + range(96, 170, 140, () => f(2, 5))
        + text(272, 174, () => Math.round(3 * f(2, 5)) + " / 3");
      route = [[0, 50, 60], [2, 180, 34, 1], [3, 180, 75, 1], [4, 180, 115, 1], [7, 264, 170, 1], [8, 260, 170]];
    };
    features["multi-size-photo-exporter"] = () => {
      const landscape = (x, y, w, h) =>
        rect(x, y, w, h, "#b7e2f3", 3)
        + rect(x + w * .58, y + h * .12, 14, 14, "#fff6c6", 7)
        + path(`M${x} ${y+h}v-${h*.32}l${w*.34} -${h*.33} ${w*.29} ${h*.32} ${w*.37} -${h*.19}V${y+h}Z`, "none", 0, "#175853");
      scene = landscape(18, 22, 166, 118)
        + rect(82, 25, 75, 112, "none", 1, "#ffffff")
        + label(54, 166, "Focus")
        + range(112, 162, 145, () => f(2, 6));
      [[200, 15, 54, 54], [262, 15, 56, 70], [200, 77, 54, 96], [262, 93, 56, 35]].forEach(([x, y, w, h], i) => {
        scene += g(landscape(x, y, w, h), null, () => f(2 + i, 2.5 + i));
      });
      route = [[0, 38, 94], [2, 120, 48, 1], [3, 225, 44], [4, 292, 46], [5, 223, 118], [6, 294, 111], [8, 256, 163, 1]];
    };
    features["client-select-matcher"] = () => {
      scene = rect(15, 9, 316, 136, "#152e41", 7);
      ["0421", "0428", "0510"].forEach((n, i) => {
        const y = 20 + i * 41;
        scene += rect(26, y, 118, 32, "#f0f6fc", 3) + text(85, y + 21, n + ".JPG", 12)
          + g(path(`M155 ${y+16}h27m-6-6 6 6-6 6`, "#82ead0"), null, () => f(1+i, 1.5+i))
          + g(rect(194, y, 124, 32, "#c9f5e7", 3) + text(256, y + 21, n + ".CR3", 12), null, () => f(1.5+i, 2+i))
          + g(rect(277, y-4, 42, 15, "#17bb93", 3) + text(298, y+7, "XMP", 10), null, () => f(4+i/2, 4.4+i/2));
      });
      scene += label(43, 172, "Collect") + range(96, 168, 134, () => f(1, 6))
        + text(276, 172, () => Math.floor(3*f(1,4)) + " sets");
      route = [[0, 40, 27], [1, 86, 40, 1], [2, 86, 77, 1], [3, 86, 120, 1], [5, 260, 114], [7, 271, 170, 1], [8, 278, 166]];
    };
    features["face-plate-blur"] = () => {
      scene=rect(15,8,316,137,"#e7f1fa",6)+rect(15,111,316,34,"#607585",3);
      scene+=rect(65,32,130,60,"#1b877d",18)+rect(72,39,116,48,"#15384b",11)
        +rect(48,70,164,55,"#0d7165",12)+rect(57,78,146,21,"#112e3c",8)
        +rect(64,81,15,15,"#fff5d7",8)+rect(181,81,15,15,"#fff5d7",8)
        +rect(91,97,78,20,"#fff",3)+text(130,111,"PZG 4827",12)
        +rect(233,69,50,56,"#bf5636",14)+rect(240,37,36,36,"#e4a570",18)
        +rect(246,51,4,4,"#1b3348",2)+rect(263,51,4,4,"#1b3348",2);
      for(const [x,y,w,h,start] of [[235,32,46,46,1],[87,94,86,26,2.5]]){
        scene+=g(rect(x,y,w,h,"#122333",1),()=>"translate("+x+" "+y+") scale("+Math.max(.001,Math.min(1,(t-start)*3))+" 1) translate("+(-x)+" "+(-y)+")",()=>t>start?1:0);
      }
      scene+=text(173,168,()=>t<2?"Find faces":t<4?"Cover plates":"Review export",13);
      route=[[0,54,157],[1,235,32,1],[1.4,280,78,1],[2.5,87,94,1],[3,173,120,1],[4,180,165,1],[7,255,144]];
    };
    features["voxel-photo-studio"] = () => {
      scene=rect(15,8,316,139,"#18283a",6);
      const block=path("M0 0 L10 -5 L20 0 L10 5Z","none",0,"#90ddb5")
        + path("M0 0 L10 5 L10 16 L0 11Z","none",0,"#288e7d")
        + path("M10 5 L20 0 L20 11 L10 16Z","none",0,"#126356");
      for(let y=0;y<5;y++) for(let x=0;x<5;x++){
        const h=1+Math.min(2,x,y,4-x,4-y);
        for(let z=0;z<h;z++){
          const start=.065*(5*y+x)+z*.46;
          const cube=z===2 ? block.replace("#90ddb5","#ffde91").replace("#288e7d","#f18d46").replace("#126356","#a7482f") : block;
          scene+=g(cube,()=>"translate("+(163+(x-y)*10)+" "+(50+(x+y)*5-z*11-65*Math.max(0,1-(t-start)*4)+5*Math.sin(t*2))+")",()=>Math.max(0,Math.min(1,(t-start)*5)));
        }
      }
      scene+=text(173,130,()=>t<3?"Build layers":t<5?"Depth map":"GLB  /  VOX",13,"#ffffff");
      scene+=range(80,165,180,()=> (1-Math.cos(t*2))/2);
      route=[[0,74,118],[1,140,75,1],[3,185,60],[4,84,165,1],[5,252,165,1],[7,172,130,1]];
    };
    features["product-spin-studio"] = () => {
      scene=rect(15,8,316,139,"#edf2f6",6);
      const tin=rect(0,0,90,109,"#103f46",8)
        +rect(0,0,90,10,"#c38c55",4)+rect(0,102,90,7,"#c38c55",3)
        +rect(33,47,24,24,"#ffcf7f",12)
        +path("M0 77 L28 58 L49 72 L64 58 L90 72 L90 95 L0 95Z","none",0,"#ad5638")
        +path("M0 87 L30 72 L48 85 L73 71 L90 82 L90 99 L0 99Z","none",0,"#082e39")
        +g(text(45,37,"SUMMIT",14,"#ffedca"),()=>"translate("+(28*Math.sin(t*2))+" 0)",()=>Math.max(0,Math.cos(t*2)))
        +g(rect(30,20,30,3,"#efcf9a",1)+rect(30,27,30,3,"#efcf9a",1)+rect(30,34,30,3,"#efcf9a",1),()=> "translate("+(-23*Math.sin(t*2))+" 0)",()=>Math.max(0,-Math.cos(t*2)));
      scene+=g(tin,()=>"translate(127 21)") +range(80,165,180,()=> (1-Math.cos(t*2))/2);
      route=[[0,75,110],[1,218,81,1],[2,124,81,1],[3,212,81,1],[4,132,81,1],[5,256,165,1],[7,90,165,1]];
    };
    features["lithophane-studio"] = () => {
      scene = rect(15,8,316,139,"#132334",6);
      const panel = (sky,far,near) => rect(0,0,202,119,sky,2)
        + rect(139,13,37,37,"#fff3c2",19)
        + path("M0 81 L55 19 L95 69 L136 43 L202 86 V119 H0 Z","none",0,far)
        + path("M0 96 L48 71 L91 93 L157 64 L202 85 V119 H0 Z","none",0,near);
      const picture = rect(-6,-6,214,131,"#d5c9a9",3)
        + panel("#ced3d7","#9caab0","#7e8992")
        + g(panel("#ffda92","#a96b3e","#513727"),null,()=>f(2,3.2));
      scene += g(picture,()=>"translate(173 78) scale("+(1-.3*Math.sin(Math.PI*f(3,6)))+" 1) skewY("+(-6*Math.sin(Math.PI*f(3,6)))+") translate(-101 -59)");
      scene += text(173,174,()=>t<2?"Photo to thickness":t<5?"Backlight":"Export STL / 3MF",13);
      route=[[0,55,136],[2,147,99,1],[4,231,91,1],[6,183,173,1]];
    };
    features["photo-cube-studio"] = () => {
      scene = rect(15, 8, 316, 142, "#e3ebf2", 6);
      const angle = () => -.58 + 2*Math.PI*f(.7,6.9);
      const square = rect(-47,-47,94,94,"#fff",0);
      ["#2687ae","#c47144","#2f785d","#7962ab"].forEach((color,i) => {
        const a=()=>angle()+i*Math.PI/2;
        const picture = rect(-45,-45,90,90,color,0)+rect(-27,-32,18,18,"#ffe79d",9)
          + path("M-45 14 L-17 -3 L-6 6 L15 -19 L45 11 L45 45 L-45 45Z","none",0,"#173c57")
          + rect(-45,25,90,20,"#56b7b7",0);
        scene += g(square+picture,()=>{
          const s=Math.sin(a()), c=Math.cos(a());
          return "matrix("+[c,-.37*s,0,.93,172+s*47,79+.37*c*47].join(" ")+")";
        },()=>Math.cos(a())>0?1:0);
      });
      scene += g(square+rect(-45,-45,90,90,"#47a18c",0)+rect(-26,-25,49,50,"#fed481",25),()=>{
        const s=Math.sin(angle()), c=Math.cos(angle());
        return "matrix("+[c,-.37*s,s,.37*c,172,79-.93*47].join(" ")+")";
      });
      scene += text(171,173,()=>t>5?"Save 3D model":"Drag to rotate",13);
      route=[[0,84,119],[1,136,79,1],[4,231,80,1],[6,175,174,1]];
    };
    features["photo-flow-studio"] = () => {
      scene = rect(15, 8, 315, 140, "#a4dbf7", 6) + rect(15, 82, 315, 66, "#176984", 2)
        + rect(233, 20, 39, 39, "#ffdb75", 20);
      for (let i = 0; i < 11; i++) {
        const h = 14 + 36*Math.abs(Math.sin(i*5));
        scene += rect(15+i*28, 82-h, 35, h, "#286052", 4);
      }
      for (let i = 0; i < 22; i++) {
        const x=30+(i*53)%246;
        scene += g(rect(0,0,20+i%5*4,3,"#a1e4e2",2),
          ()=>"translate("+(x+f(1,2)*12*Math.sin(t*4+i))+" "+(88+i*13%55)+")");
      }
      scene += g(rect(70,112,157,4,"#ffe097",2)+text(227,121,"➜",23,"#ffe097"),()=>"translate(0 0)",()=>f(0,1)-f(3,4));
      scene += text(171,174,()=>t<2?"Draw motion":t<5?"Water ripples":"Save loop",13);
      route = [[0,70,114],[2,229,114,1],[4,274,72],[6,191,174,1]];
    };
    features["photo-jigsaw"] = () => {
      scene = rect(22, 8, 302, 138, "#132f41", 6);
      const tiles = ["#57bfca", "#ffbb57", "#87d8dc", "#1a746b", "#f68450", "#229786"];
      tiles.forEach((color, i) => {
        const x = 68 + i%3 * 70, y = 20 + Math.floor(i/3) * 57;
        const k = i === 1 ? f(2, 3) : i === 5 ? f(4, 5) : 1;
        let piece = rect(0, 0, 69, 56, color, 2);
        if(i%3) piece += rect(-10, 20, 20, 17, color, 8);
        if(i>=3) piece += rect(26, -10, 18, 21, color, 8);
        if(i===1) piece += rect(20, 9, 29, 29, "#fff6ba", 15);
        if(i>=3) piece += rect(9, 34, 43, 5, "#ffffff85", 3);
        scene += g(piece, () => "translate("+(x+(1-k)*(i===1?81:36))+" "+(y+(1-k)*10)+")");
      });
      scene += text(171, 174, () => t>5?"Puzzle solved":t>2?"5 / 6 pieces":"Match the shapes", 13);
      route = [[0, 68, 86],[1, 244, 53,1],[3, 167, 48,1],[4, 281, 108,1],[5, 244, 103,1],[7, 171, 171]];
    };
    features["photo-kaleidoscope"] = () => {
      const petal = path("M0 0Q-28-38 0-70Q28-38 0 0", "#ffda81", 1, "#f57564")
        + path("M0-8Q-14-33 0-57Q14-33 0-8", "#64d5ca", 2, "#153a5c")
        + dot(0, -37, 6, "#ffd685");
      let flower = "";
      for (let i = 0; i < 12; i++) {
        flower += g(petal, () => at(0, 0, 1, 30 * i + 32 * f(3, 6)), () => f(.12 * i, .12 * i + .5));
      }
      scene = rect(12, 4, 194, 176, "#101c32", 8)
        + g(flower, () => at(109, 92, 1 + .1 * Math.sin(t * 2), 65 * f(1, 7)))
        + dot(109, 92, 11, "#ffd685") + dot(109, 92, 6, "#16304c")
        + label(264, 38, "Mirrors") + range(222, 58, 100, () => f(0, 2))
        + label(264, 93, "Spiral") + range(222, 113, 100, () => f(3, 6))
        + rect(222, 138, 100, 30, "#006c55") + text(272, 158, "Loop GIF", 12, "#fff");
      route = [[0, 240, 59], [2, 321, 59, 1], [3, 222, 113], [5, 296, 113, 1], [7, 271, 156, 1], [8, 276, 161]];
    };
    features["photo-music-box"] = () => {
      const scan = () => f(1, 7);
      scene = rect(15, 5, 316, 145, "#102338", 6)
        + rect(24, 13, 298, 59, "#78c9ef", 2)
        + dot(241, 32, 13, "#ffe59e")
        + path("M24 72V57L86 22L140 54L175 36L223 62L285 40L322 60V72Z", "none", 0, "#266477")
        + path("M24 72V65L102 48L167 67L238 50L322 69V72Z", "none", 0, "#25866d");
      [0, 2, 4, 5, 3, 2, 1, 3, 0, 2, 4, 2, 5, 3, 2, 0].forEach((n, i) => {
        scene += rect(26 + 18.5*i, 134 - n * 10, 15, 7,
          () => i <= 16 * scan() ? "#82efd0" : "#33516d", 1);
      });
      scene += rect(() => 24 + 294 * scan(), 13, 3, 129, "#fff", 1)
        + label(40, 174, "Play") + range(88, 170, 145, scan)
        + text(277, 174, () => t > 7 ? "WAV" : "96 BPM");
      route = [[0, 30, 46], [1, 39, 171, 1], [2, 68, 54], [6, 278, 47], [8, 279, 173, 1]];
    };
    features["photo-delivery-checker"] = () => {
      scene = rect(16, 6, 314, 136, "#142f43", 6);
      ["2048 px", "GPS tags", "600 px"].forEach((value, i) => {
        const y = 18 + 40 * i;
        scene += rect(27, y, 292, 32, "#f3f7fb", 4) + text(86, y + 21, "IMG_00" + (41 + i), 12)
          + g(text(177, y + 21, value, 12), null, () => f(1 + i, 1.4 + i))
          + g(rect(232, y + 4, 78, 24, i ? "#ffe5bc" : "#bdebdc", 4)
          + text(271, y + 21, i ? "Review" : "Pass", 12), null, () => f(2 + i, 2.5 + i));
      });
      scene += label(42, 173, "Check") + range(92, 168, 135, () => f(1, 5))
        + text(276, 173, () => t > 6 ? "Save CSV" : Math.round(3 * f(1, 5)) + " / 3");
      route = [[0, 37, 26], [1, 40, 172, 1], [2, 175, 33], [3, 175, 77], [4, 175, 116], [7, 271, 168, 1], [8, 275, 173]];
    };
    features["photo-redactor"] = () => {
      scene = rect(22, 4, 302, 142, "#e3edf4", 5)
        + rect(39, 15, 268, 120, "#ffffff", 3)
        + rect(39, 15, 268, 29, "#142f43", 3)
        + text(107, 35, "NORTHLINE", 13, "white")
        + text(115, 67, "London   →   York", 14)
        + text(105, 93, "Morgan Reed", 12)
        + text(99, 116, "NL78259134", 12);
      for (let i=0; i<9; i++) scene += rect(211+i*8, 62, i%2?5:2, 52, "#142f43", 0);
      scene += g(rect(55, 78, 103, 19, "#10151c", 1), null, () => f(1, 2))
        + g(rect(206, 57, 81, 62, "#10151c", 1), null, () => f(3, 4))
        + g(rect(55, 101, 103, 19, "#10151c", 1), null, () => f(5, 6))
        + text(170, 174, () => t>6 ? "Review PNG" : "Cover private details", 13);
      route = [[0, 43, 72], [1, 55, 78, 1], [2, 158, 97], [3, 206, 57, 1], [4, 287, 119], [5, 55, 101, 1], [6, 158, 120], [7, 208, 171, 1]];
    };
    features["document-scanner"] = () => {
      scene = rect(19, 6, 304, 134, "#173448", 6);
      for (const x of [54, 211]) {
        let sheet = rect(x, 17, 80, 110, x === 54 ? "#ccd5df" : "#fff", 2)
          + rect(x+10, 29, 39, 6, "#13795f", 1);
        for (let i=0;i<7;i++) sheet+=rect(x+10, 46+i*9, i%3===2?39:60, 3, "#51687d", 1);
        if (x===54) scene += '<g transform="rotate(-10 94 72)">'+sheet+'</g>';
        else scene += g(sheet,null,()=>f(3,4));
      }
      scene += g(rect(47, 20, 95, 3, "#48ebba", 1), () => "translate(0 " + 102*f(1,3) + ")", () => 1-f(3,4))
        + text(171, 79, "→", 25, "#fff")
        + text(170, 172, () => t>5?"Save PDF":"Detect corners", 13);
      route = [[0, 39, 17], [1, 38, 23, 1], [3, 141, 123], [4, 249, 96], [6, 207, 173, 1]];
    };
    features["lens-usage-analyzer"] = () => {
      scene = rect(20, 6, 304, 136, "#142f42", 6);
      [24, 35, 50, 70, 85, 135].forEach((mm, i) => {
        const x = 38 + 46*i, h = [28, 63, 89, 49, 38, 19][i];
        scene += rect(x, () => 112-h*f(1+i*.3, 2.1+i*.3), 30, () => h*f(1+i*.3, 2.1+i*.3), i===2?"#91f4cf":"#7fb0d3", 2)
          + text(x+15, 130, String(mm), 12, "#fff");
      });
      scene += g(rect(123, 49, 92, 26, "#fff", 4) + text(169, 66, "50 mm · 42", 12),null,()=>f(4,4.5))
        + text(172, 172, () => t > 6 ? "Export report" : "Focal length (mm)", 13);
      route = [[0, 48, 117], [1, 54, 98], [3, 140, 94], [4, 143, 60, 1], [6, 193, 172, 1]];
    };
    features["photo-exposure-scopes"] = () => {
      scene = rect(18, 6, 310, 138, "#142637", 6);
      for (let i = 0; i < 42; i++) {
        const x=31+i*6.75;
        scene += rect(x, () => 126-(7+Math.pow(Math.sin(i*.15),6)*78)*f(0.5,2), 5, () => (7+Math.pow(Math.sin(i*.15),6)*78)*f(.5,2), i<3?"#63a4fa":i>=39?"#fd6d7d":"#89e6d3",1);
      }
      scene += g(rect(283, 23, 2, 107, "#ff7683", 1) + text(243, 34, "High", 12, "#fff"), null, () => f(2,3))
        + g(rect(50, 23, 2, 107, "#66aaff", 1) + text(80, 34, "Low", 12, "#fff"), null, () => f(3.5,4.5))
        + text(172, 172, () => t>6?"Save report":"Inspect exposure", 13);
      route = [[0, 62, 118], [1, 130, 92], [3, 283, 45, 1], [5, 50, 43, 1], [7, 188, 173, 1]];
    };
    features["lens-correction"] = () => {
      const progress = () => f(3.6, 6.9);
      const bend = () => 1 - progress();
      const arch = (x) => "M"+x+" 17Q"+(x+(x-174)*.48*bend())+" 78 "+x+" 139";
      const cross = (y) => "M74 "+y+"Q174 "+(y+(y-78)*.58*bend())+" 274 "+y;
      let grid = "";
      for (let i = 0; i < 5; i++) {
        grid += path(() => arch(74+i*50), white, 1.3);
        grid += path(() => cross(17+i*30.5), white, 1.3);
      }
      scene = photo("alps") + g(rect(54,8,240,140,"#081833"),null,()=>.37-.27*progress()) +
        g(grid,null,()=>.78-.62*f(7.9,9.4)) +
        path(()=>arch(74), "#6afdd9", 2.6) +
        g(dot(74,17,4,teal,white),null,()=>f(.3,.8)) +
        g(dot(()=>74-24*bend(),78,4,teal,white),null,()=>f(1.1,1.5)) +
        g(dot(74,139,4,teal,white),null,()=>f(2,2.4)) +
        label(43,174,"Lens") + range(96,170,136,()=>.81-.55*progress()) +
        text(268,174,()=>Math.round(-21*progress())+"%");
      route=[[0,118,32],[.7,74,17,1],[1.5,50,78,1],[2.3,74,139,1],[3.6,206,170,1],[6.9,131,170],[8,74,78],[9.5,237,92]];
    };
    features["hdr-exposure-fusion"] = () => {
      const at = () => 54+240*f(4.6,7.4);
      const strength = () => .22+.58*f(3.2,5.4)-.25*f(7.1,8.3);
      const source = use("alps",54,8);
      const reveal = source + g(rect(54,8,240,140,"#ffb448"),null,()=>.12*strength());
      scene = photo("alps") +
        g(rect(54,8,240,140,"#061022"),null,()=>.62*(1-f(.9,1.8)+f(3.6,4.6))) +
        g(rect(54,8,240,140,white),null,()=>.68*(f(1.8,2.7)-f(3.5,4.6))) +
        clip(reveal,rect(54,8,()=>at()-54,140,white)) +
        g(rect(-1,8,2,140,white)+dot(0,78,7,white),()=>"translate("+at()+" 0)",()=>f(4.4,4.8)-f(7.2,7.6))+
        label(44,174,"Blend")+range(100,170,130,strength)+
        text(268,174,()=>f(4.6,7.4)>.95?"HDR":f(1.8,2.7)>.9?"+2 EV":f(.9,1.8)>.9?"0 EV":"−2 EV");
      route=[[0,72,84],[1,122,84,1],[2.4,206,84,1],[3.4,130,170],[4.4,54,78,1],[7.3,294,78],[8.4,186,170,1],[9.4,146,170]];
    };
    features["luminosity-masks"] = () => {
      const edge = () => 54 + 240 * (1 - f(.6,3.5) + f(5.6,8.1));
      const x = () => .22 + .57 * f(4.1,6.2) - .16 * f(8,9.6);
      const mask = '<g style="filter:grayscale(1) contrast(1.5)">' + use("alps",54,8) + '</g>';
      scene = photo("alps") +
        clip(mask, rect(edge,8,()=>294-edge(),140,white)) +
        g(rect(54,8,240,140,"#ffac39",4),null,()=>.26*f(5.6,8.1)) +
        g(rect(-1,8,2,140,white) + dot(0,78,8,white) + path("M-1 75l-3 3 3 3m2 0 3-3-3-3",ink,1.4),()=> "translate("+edge()+" 0)",()=>1-f(7.7,8.2)) +
        label(47,174,"Lights") + range(104,170,130,x) +
        text(268,174,()=>Math.round(x()*100)+"%");
      route=[[0,284,78],[.6,294,78,1],[3.5,54,78],[4.1,130,170,1],[6.2,206,170],[8,206,170],[9.6,186,170]];
    };
    features["seam-carving"] = () => {
      frame = 2.2;
      const width = () => 264 - 106 * f(3, 7) + 55 * f(8, 9.6);
      scene =
        clip(
          g(use("alps"), () => `translate(${174 - width() / 2} 9) scale(${width() / 240} 1)`) +
            use("person", 54, 9),
          rect(() => 174 - width() / 2, 9, width, 140, white, 6),
        ) +
        g(
          repeat(8, (i) =>
            path(`M${51 + (i % 4) * 11 + (i > 3 ? 204 : 0)} 10l-6 33 9 42-6 32 4 30`, "#ffdf61", 2),
          ),
          null,
          show(1.1, 3.1),
        ) +
        label(45, 174, "Width") +
        range(99, 170, 140, () => width() / 264) +
        text(280, 174, () => Math.round((100 * width()) / 264) + "%");
      route = [
        [0, 244, 32],
        [1, 85, 52, 1],
        [3, 239, 167, 1],
        [7, 183, 167],
        [8, 183, 167],
        [9.6, 212, 167],
      ];
    };
    const signature = path("M1 19Q17-6 18 4T8 16T23 12Q18 30 36 4Q23 23 41 12L56 10", white, 1.8);
    features.watermark = () => {
      const stamp = () => at(73 + 150 * f(2, 4), 29 + 82 * f(2, 4));
      scene =
        photo("alps") +
        g(rect(-4, -1, 64, 25, ink, 2), stamp, () => 1 - f(0.5, 1.85)) +
        g(signature, stamp, () => 1 - 0.58 * f(5, 6) + 0.44 * f(7, 8)) +
        g(border(-4, -1, 64, 25), stamp, show(0.5, 8.3)) +
        label(55, 174, "Opacity") +
        range(124, 170, 128, () => 1 - 0.58 * f(5, 6) + 0.44 * f(7, 8)) +
        text(277, 174, "©", 18);
      route = [
        [0, 300, 120],
        [2, 99, 42, 1],
        [4, 249, 124],
        [5, 252, 166, 1],
        [6, 178, 166],
        [7, 178, 166],
        [8, 234, 166],
        [9, 314, 120],
      ];
    };
    function compare(art, result, caption) {
      const x = () => 54 + 240 * (f(1.2, 3.8) - 0.86 * f(4, 6) + 0.43 * f(6.3, 8.1));

      scene =
        photo(art) +
        clip(clip(result, rect(54, 8, 240, 140, white, 6)), rect(0, 0, x, 150)) +
        path(() => `M${x()} 8v140`, white) +
        dot(x, 78, 9, white, line) +
        path(() => `M${x() - 2} 75v6m4-6v6`, muted, 1.5) +
        text(54, 171, caption, 12, teal, "start") +
        text(294, 171, "Original", 12, muted, "end");
      route = [
        [0, 87, 156],
        [1.2, 54, 78, 1],
        [3.8, 294, 78],
        [4, 294, 78],
        [6, 88, 78],
        [6.3, 88, 78],
        [8.1, 191, 78],
        [9, 281, 140],
      ];
    }
    features["saliency-map-generator"] = () =>
      compare(
        "bay",
        photo("bay") +
          rect(54, 8, 240, 140, "#102866", 4, "none", { opacity: 0.8 }) +
          dot(131, 68, 65, "url(#pt-hot)") +
          dot(232, 47, 40, "url(#pt-hot)"),
        "Heatmap",
      );
    features["depth-map-generator"] = () =>
      compare(
        "alps",
        rect(54, 8, 240, 140, "#293342") +
          path("M54 105 87 46 141 81 236 51 294 98V148H54Z", "none", 0, "#566071") +
          path("M54 119 110 63 127 70 163 23 215 86 229 77 294 122V148H54Z", "none", 0, "#919ba9") +
          path("M54 93 120 108 201 130 294 82V148H54Z", "none", 0, "#dae2e7") +
          '<use href="#pt-trees" x="54" y="8" style="filter:brightness(0) invert(1)"/>',
        "Depth map",
      );
    features["color-palette-extractor"] = () => {
      const colors = ["#89CACC", "#FFE7A5", "#EFAA68", "#C9513C", "#772E40", "#253F4D"];
      const pts = [
        [85, 43],
        [221, 55],
        [104, 78],
        [198, 95],
        [115, 114],
        [235, 132],
      ];
      scene =
        photo("dunes", 54, 2, 220) +
        repeat(6, (i) =>
          g(
            rect(54 + i * 37, 140, 34, 25, colors[i], 4) +
              dot(...pts[i], 6, colors[i], white, { "stroke-width": 2 }),
            null,
            show(0.6 + i * 0.86),
          ),
        ) +
        text(164, 182, () => colors[Math.min(5, Math.floor(t / 1.02))], 12);
      route = [
        [0, 297, 138],
        ...pts.map(([x, y], i) => [0.6 + i * 0.86, x, y, 1]),
        [6.7, 254, 153, 1],
        [9, 302, 124],
      ];
    };
    features["exif-extractor"] = () => {
      frame = 2;
      scene =
        paper(16, 31, 128, 118) +
        photo("bay", 22, 37, 116) +
        text(80, 128, "IMG_2814.JPG", 12) +
        label(166, 35, "PHOTO METADATA") +
        ["Lens   50 mm", "ISO     200", "GPS    24° N"]
          .map((v, i) =>
            g(
              text(166, 60 + 25 * i, v, 13, ink, "start") + dot(288, 56 + 25 * i, 4, i === 2 ? red : teal),
              null,
              () => 1 - f(3 + i * 0.55, 3.6 + i * 0.55),
            ),
          )
          .join("") +
        g(text(232, 87, "Metadata removed", 12, teal), null, show(5)) +
        chip(165, 127, 136, () => (t < 5 ? "Remove all" : "Save clean copy"));
      route = [
        [0, 80, 120],
        [1, 86, 68, 1],
        [2.9, 212, 139, 1],
        [5, 289, 74],
        [7.1, 244, 139, 1],
        [9, 302, 122],
      ];
    };
    features["image-forensics"] = () => {
      frame = 5.4;
      scene =
        photo("bay") +
        g(
          rect(54, 8, 240, 140, "#121a31") +
            path("M54 73 92 69 129 93 186 86 225 62 294 49M55 92H294M224 47l-6 55 30-6-6-49Z", "#8ebdc4", 1) +
            dot(131, 69, 31, "none", "#ffaa94") +
            repeat(15, (i) =>
              path(
                `M${226 + (i % 5) * 4} ${37 + 10 * Math.floor(i / 5)}l-2 10`,
                i % 2 ? "#f9c48d" : "#fc7871",
                1.8,
              ),
            ),
          null,
          show(1.4, 8.5),
        ) +
        g(border(201, 23, 65, 86), null, show(4, 6.2)) +
        label(56, 171, "JPEG error level") +
        range(185, 167, 104, () => 0.1 + 0.7 * f(2, 4));
      route = [
        [0, 180, 100],
        [1.2, 77, 166, 1],
        [2, 195, 164, 1],
        [4, 268, 164],
        [5, 208, 30],
        [7, 261, 103, 1],
        [9, 302, 126],
      ];
    };

    const page = (x, y, kind = "PDF") =>
      g(
        paper(0, 0, 99, 127) +
          badge(-6, 8, kind) +
          photo("alps", 13, 38, 73) +
          photo("bay", 13, 84, 73 * 0.86) +
          path("M82 1V17H98", line, 1),
        at(x, y),
      );
    const print = (art, label) =>
      paper(0, 0, 92, 73) + photo(art, 5, 5, 82) + text(8, 66, label, 11, ink, "start");
    function formatPicker(files, y = 151) {
      const w = 84,
        offset = (348 - files.length * w) / 2;
      return files
        .map((format, i) =>
          chip(
            offset + i * w,
            y,
            78,
            format,
            () => (t > 2.2 && cycle % files.length === i ? teal : "#edf2f6"),
            () => (t > 2.2 && cycle % files.length === i ? white : ink),
          ),
        )
        .join("");
    }
    features["pdf-to-image"] = () => {
      frame = 7;
      const formats = ["JPG", "PNG", "WebP"];
      const name = (i) => () => `0${i + 1}.${choose(...formats).toLowerCase()}`;
      scene =
        g(page(36, 11), () => at(0, -4 * f(0.9, 1.4) + 4 * f(2, 2.6))) +
        g(arrow(155, 76), null, show(2.3)) +
        g(
          rect(45, () => 47 + 80 * f(2.4, 5.6), 82, 3, "#0ab580"),
          null,
          show(2.35, 5.45),
        ) +
        repeat(2, (i) =>
          g(
            print(i ? "bay" : "alps", name(i)),
            () => {
              const a = f(3 + i * 1.6, 4.6 + i * 1.6);
              return at(
                49 + a * (151 + 23 * i),
                49 + 46 * i - a * (38 - 21 * i),
                0.68 + 0.23 * a,
                i ? 5 * a : -4 * a,
              );
            },
            show(2.95 + i * 1.6),
          ),
        ) +
        formatPicker(formats) +
        g(chip(155, 100, 46, "ZIP", ink), null, show(6.7));
      route = [
        [0, 26, 119],
        [0.9, 86, 67, 1],
        [2.2, 85, 158, 1],
        [3.4, 136, 88],
        [5.8, 251, 100],
        [7.8, 180, 112, 1],
        [9, 303, 147],
      ];
    };
    features["image-to-pdf"] = () => {
      const images = ["dunes", "bay", "alps"];
      scene =
        paper(211, 14, 111, 153) +
        badge(204, 20, "PDF") +
        arrow(149, 91) +
        repeat(3, (i) =>
          g(paper(0, 0, 83, 42) + photo(images[i], 12, 3, 60), () =>
            at(32, 13 + 52 * i + (i === 0 ? 52 : i === 1 ? -52 : 0) * f(1, 2.5)),
          ),
        ) +
        repeat(3, (i) =>
          g(
            photo(images[[1, 0, 2][i]], 0, 0, 60),
            () => at(44 + 191 * f(3 + i, 4 + i), 16 + 52 * i + (34 - 14 * i) * f(3 + i, 4 + i)),
            show(3 + i),
          ),
        ) +
        chip(125, 141, 74, () => (t < 6 ? "Combine" : "Save PDF"));
      route = [
        [0, 22, 88],
        [1, 69, 32, 1],
        [2.5, 69, 83],
        [3, 162, 150, 1],
        [6, 276, 123],
        [8, 158, 153, 1],
        [9, 212, 120],
      ];
    };
    features["image-converter"] = () => {
      const formats = ["JPG", "PNG", "WebP"];
      scene =
        paper(16, 20, 119, 113) +
        photo("dunes", 22, 27, 107) +
        text(76, 115, () => choose("RAW", "HEIC", "PNG"), 15) +
        arrow() +
        paper(205, 20, 126, 113) +
        g(photo("dunes", 211, 27, 114) + text(268, 115, () => choose(...formats), 15, teal), null, show(4.9)) +
        g(
          range(220, 78, 97, () => f(2.2, 5)),
          null,
          show(2, 4.85),
        ) +
        formatPicker(formats);
      route = [
        [0, 28, 145],
        [0.85, 71, 64, 1],
        [2.2, 85, 157, 1],
        [4, 184, 100],
        [6, 283, 115, 1],
        [9, 312, 143],
      ];
    };
    function compress(pdf) {
      const a = () => f(1.5, 4.8) - 0.25 * f(5, 6.4) + 0.13 * f(7, 8);
      const start = pdf ? 9.4 : 3.8;
      scene =
        (pdf
          ? page(32, 15)
          : paper(14, 25, 134, 105) + photo("alps", 21, 32, 120) + text(81, 117, "Peak.jpg")) +
        label(170, 39, "Original") +
        text(318, 39, start + " MB", 13, ink, "end") +
        rect(170, 48, 148, 10, "#90a3b3") +
        label(170, 89, "Output") +
        text(318, 89, () => (start * (1 - 0.84 * a())).toFixed(2) + " MB", 14, teal, "end") +
        rect(170, 98, () => 148 * (1 - 0.84 * a()), 10, teal) +
        text(244, 133, () => Math.round(84 * a()) + "% smaller", 13, teal) +
        label(26, 169, "Quality") +
        range(93, 165, 176, () => 1 - a() * 0.56) +
        text(302, 169, () => Math.round(100 - 56 * a()) + "%");
      route = [
        [0, 51, 72],
        [1.5, 269, 164, 1],
        [4.8, 170, 164],
        [5, 170, 164],
        [6.4, 195, 164],
        [7, 195, 164],
        [8, 183, 164],
        [9, 284, 128],
      ];
    }
    features["pdf-compressor"] = () => compress(true);
    features["image-compressor"] = () => compress(false);
    features["csv-to-pdf"] = () => {
      const bars = [0.42, 0.7, 0.52, 0.9];
      scene =
        paper(13, 41, 123, 102) +
        chip(21, 49, 43, "CSV") +
        repeat(4, (i) =>
          repeat(3, (j) => rect(22 + j * 35, 80 + i * 14, 32, 10, j === 0 ? "#9cd4bf" : "#e4efec", 1)),
        ) +
        arrow(149, 92) +
        paper(196, 9, 135, 164) +
        g(
          badge(189, 16, "PDF") +
            dot(311, 29, 7, teal) +
            text(209, 58, "Quarterly report", 12, ink, "start") +
            rect(209, 67, 106, 3, ink),
          null,
          show(1.3),
        ) +
        repeat(4, (i) =>
          g(
            text(209, 90 + i * 17, "Q" + (i + 1), 10, ink, "start") +
              rect(
                236,
                82 + i * 17,
                () => 80 * bars[i] * f(2 + i * 0.7, 3.4 + i * 0.7),
                9,
                () => (t < 6 ? teal : blue),
                2,
              ),
            null,
            show(2 + i * 0.7),
          ),
        ) +
        dot(149, 144, 8, teal) +
        dot(173, 144, 8, blue);
      route = [
        [0, 85, 150],
        [1, 54, 99, 1],
        [3, 249, 83],
        [5, 274, 126],
        [6, 173, 144, 1],
        [8, 309, 31],
        [9, 305, 86],
      ];
    };
    features["pdf-image-studio"] = () => {
      frame = 6.1;
      const a = () => f(3, 4.8);
      scene =
        page(20, 16) +
        paper(146, 14, 158, 141) +
        clip(
          g(use("bay", -72, -42, 0.6), () => at(224, 84, 1, 90 * (1 - a()))),
          rect(152, 20, 146, 129),
        ) +
        g(border(175, 46, 99, 74), null, show(5, 7)) +
        chip(43, 158, 65, "Rotate") +
        chip(116, 158, 58, "Crop", ink) +
        chip(182, 158, 119, "Combine PDF") +
        g(
          clip(use("bay", 17, 39, 0.45), rect(29, 50, 81, 65, white, 3)),
          () => at(155 * (1 - f(7.1, 8.2)), 0),
          show(7),
        );
      route = [
        [0, 57, 83],
        [1, 229, 72, 1],
        [3, 71, 166, 1],
        [5, 143, 166, 1],
        [5.5, 176, 45, 1],
        [6.5, 274, 120],
        [7, 224, 165, 1],
        [9, 79, 79],
      ];
    };
    features["text-case-converter"] = () => {
      frame = 4.6;
      const words = ["the golden hour", "The Golden Hour", "GOLDEN HOUR", "We recieve photos", "We receive photos"];
      scene = paper(28,16,292,149) + label(46,40,"Text editor")
        + text(46,69,()=>words[Math.min(4,Math.floor(t/1.6))],19,ink,"start")
        + path("M46 80H302",line,1)
        + repeat(3,i=>chip(46+88*i,91,80,["Title","UPPER","Review"][i],()=>Math.min(2,Math.floor(t/1.6))===i?teal:"#eef3f7",()=>Math.min(2,Math.floor(t/1.6))===i?white:ink))
        + text(46,146,()=>t<4.8?"Change the selected text":t<6.4?"Spelling suggestion":"Correction applied",13,teal,"start");
      route=[[0,63,59],[1.6,85,103,1],[3.2,175,103,1],[4.8,258,103,1],[6.4,107,142,1],[8,275,71]];
    };

    features["passport-photo"] = () => {
      const a = () => f(3.4, 5.5);
      const portrait =
        use("bay") + g(rect(0, 0, 240, 140, "#c7e2f0", 0), null, () => f(0.65, 2.45)) + use("person");
      scene =
        clip(
          g(portrait, () => at(54 - 75 * a(), 13 - 7 * a())),
          rect(
            () => 54 - 19 * a(),
            13,
            () => 240 - 141 * a(),
            140,
            white,
            4,
          ),
        ) +
        g(
          border(125, 15, 98, 126) + path("M125 69h98", white, 1, "none", { "stroke-dasharray": "5 4" }),
          () => at(-90 * a(), 0),
          show(0.8),
        ) +
        repeat(4, (i) =>
          g(
            clip(g(portrait, at(-36, 0, 0.56)), rect(0, 0, 62, 78, white, 2)),
            at(164 + (i % 2) * 68, 9 + Math.floor(i / 2) * 82),
            show(5.5 + i * 0.4),
          ),
        ) +
        text(87, 176, "35 × 45 mm") +
        text(230, 182, () => (t < 5 ? "Auto crop" : "Print sheet"));
      route = [
        [0, 52, 128],
        [0.8, 84, 169, 1],
        [2, 127, 16],
        [3, 225, 141],
        [3.4, 237, 172, 1],
        [7, 265, 125],
        [9, 314, 118],
      ];
    };
    features["exif-photo-border"] = () => {
      scene =
        paper(52, 7, 244, 164) +
        g(photo("bay", 0, 0, 240), () => at(54 + 8 * f(1, 3), 9 + 8 * f(1, 3), 1 - 0.065 * f(1, 3))) +
        g(
          text(65, 161, "50 mm", 11, ink, "start") +
            text(133, 161, "ƒ/2.8   ·   1/250 s   ·   ISO 100", 10, ink, "start"),
          null,
          show(3),
        ) +
        g(
          rect(53, 149, 242, 21, ink, 2) +
            text(65, 163, "50 mm", 11, white, "start") +
            text(133, 163, "ƒ/2.8   ·   1/250 s   ·   ISO 100", 10, white, "start"),
          null,
          show(5.7),
        ) +
        dot(319, 58, 10, white, line) +
        dot(319, 89, 10, ink);
      route = [
        [0, 225, 105],
        [1, 319, 58, 1],
        [3, 83, 157, 1],
        [5.7, 319, 89, 1],
        [8, 247, 156],
        [9, 301, 130],
      ];
    };
    features["median-stacking"] = () => {
      const walker = (x) =>
        g(
          dot(0, -31, 5, "#3f2636") + path("M-5-24H5L8-9H-7Z", red, 2, red) + path("M-3-9-6 0M4-9 8 0", ink, 4),
          at(x, 132),
        );
      const shots = [49, 104, 171];
      scene =
        photo("dunes", 69, 6, 210) +
        clip(
          g(
            walker(0),
            () => at(shots[Math.min(2, Math.floor(t / 1.3))] * 0.875 + 69, -12),
            () => 1 - f(4.8, 6),
          ),
          rect(69, 6, 210, 122),
        ) +
        repeat(3, (i) =>
          g(
            rect(-2, -2, 60, 37, () => (t > i * 1.3 ? teal : line)) +
              g(use("dunes") + walker(shots[i]), at(0, 0, 0.233)),
            at(32 + i * 66, 141),
          ),
        ) +
        chip(234, 146, 83, () => (t < 5 ? "Median" : "Stacked"));
      route = [
        [0, 27, 120],
        [0.5, 56, 158, 1],
        [1.3, 125, 158, 1],
        [2.6, 184, 158, 1],
        [4.6, 262, 157, 1],
        [7, 156, 116],
        [9, 279, 85],
      ];
    };
    features["astrophotography-noise-reducer"] = () => {
      frame = 5.6;
      const sweep = () => 44 + 260 * f(2.1, 8.4);
      const stars = repeat(92, (i) =>
        dot(42 + (i * 197 % 261), 8 + (i * i * 19 % 137), i % 7 ? 0.95 : 1.8, "#fcfcff")
      );
      const noise = repeat(320, (i) =>
        dot(41 + (i * 83 % 266), 6 + (i * 41 % 141), 1.45, ["#74cef6","#9b90ff","#ff9fbe"][i%3])
      );
      scene = clip(
        rect(39,5,270,143,"url(#pt-dark)") +
        g(noise, null, .46) + rect(39,5,()=>sweep()-39,143,"url(#pt-dark)",0) + stars +
        path(()=> "M" + sweep() + " 6v140",white,1.4) + dot(sweep,77,5,white),
        rect(39,5,270,143,white,7)
      ) + text(43,171,"Denoise",12,ink,"start") + range(112,167,192,()=>f(2.1,8.4),blue);
      route = [[0,84,112],[1.4,112,167,1],[2.1,112,167],[8.4,304,167],[9,273,125]];
    };
    features["milky-way-stacker"] = () => {
      frame = 5.6;
      const align = () => 1 - f(3.5, 6.5);
      const stars = repeat(46, (i) => {
        const x = 44 + i * 197 % 253, y = 15 + i * i * 19 % 103;
        return dot(x, y, i%3 ? 1 : 1.7, white)
          + dot(() => x + 16 * align(), () => y - 7 * align(), 1.4, "#79e9f6")
          + dot(() => x - 16 * align(), () => y + 7 * align(), 1.4, "#ffc988");
      });
      scene = clip(rect(39,5,270,142,"url(#pt-dark)") + stars +
        g(rect(39,5,270,140,"#15c9af",0),null,()=>.25*(f(1.4,2.6)-f(3,4))) +
        path("M40 129 L110 96 L154 127 L221 88 L309 133",white,1.3) +
        g(path("M63 36L272 91","#ffe2c0",1.1),null,()=>1-f(6.4,7.6)),
        rect(39,5,270,143,white,7)
      ) + text(42,171,"Align",12,ink,"start") + range(97,167,202,()=>f(3.5,6.5),blue);
      route = [[0,89,118],[1.3,120,84,1],[3,97,167],[3.5,97,167,1],[6.5,299,167],[8.7,238,79]];
    };
    features["ai-light-pollution-remover"] = () => {
      frame = 5.6;
      const sweep = () => 42 + 260 * f(2.1, 8.4);
      const sky = repeat(70, (i) =>
        dot(44 + i * 197 % 256, 10 + i * i * 19 % 90, i % 6 ? 1 : 1.8, white)
      );
      const glow = repeat(22, (i) =>
        g(rect(sweep, 6 + i * 6, () => 309 - sweep(), 7, "#ffb761", 0), null, .2 + i * .025)
      );
      scene = clip(
        rect(39,5,270,143,"url(#pt-dark)") + sky + glow +
        path("M39 124L93 101L143 123L204 91L249 117L309 99",white,1.4) +
        path(() => "M" + sweep() + " 6v140",white,1.4) + dot(sweep,77,5,white),
        rect(39,5,270,143,white,7)
      ) + text(43,171,"Glow",12,ink,"start") + range(100,167,201,()=>f(2.1,8.4),blue);
      route = [[0,84,112],[1.4,100,167,1],[2.1,100,167],[8.4,301,167],[9,273,125]];
    };
    features["ai-image-enhancer"] = () => {
      frame = 5.6;
      const sweep = () => 42 + 260 * f(2.1, 8.4);
      const mountain = path("M39 116L90 77L126 104L196 46L237 92L264 72L309 116",white,2);
      const grain = repeat(152, (i) =>
        g(dot(44 + i * 151 % 256, 10 + i * i * 19 % 135, i % 6 ? 1 : 2, i%3?white:ink),
          null, () => 44 + i * 151 % 256 > sweep() ? .65 : 0)
      );
      scene = clip(
        rect(39,5,270,143,"#55a1b6",0) + dot(107,49,21,"#ffdc90") +
        mountain + path("M39 128H309M58 135H132M193 140H274",white,1.4) +
        g(rect(sweep,5,()=>309-sweep(),143,ink,0),null,.53) + grain +
        path(() => "M" + sweep() + " 6v140",white,1.4) + dot(sweep,77,5,white),
        rect(39,5,270,143,white,7)
      ) + text(43,171,"Detail",12,ink,"start") + range(100,167,201,()=>f(2.1,8.4),blue);
      route = [[0,84,112],[1.4,100,167,1],[2.1,100,167],[8.4,301,167],[9,273,125]];
    };
    features["ai-motion-blur-remover"] = () => {
      frame = 5.6;
      const sweep = () => 42 + 260 * f(2.1, 8.4);
      const blur = () => 1 - f(2.1, 8.4);
      const wheel = (x) => dot(x, 105, 17, ink) + dot(x,105,8,white);
      const car = rect(94,74,164,32,blue,10) + rect(129,50,90,31,blue,12) +
        rect(139,57,30,17,white,4) + rect(176,57,33,17,white,4) +
        wheel(132) + wheel(221) + dot(249,86,5,white);
      scene = clip(
        rect(39,5,270,143,"#e7f2f5",5) +
        path("M40 123H308","#90b1c2",2) +
        repeat(9,(i)=>g(car,()=> "translate("+(i-4)*5*blur()+" 0)", () => i===4?1-.81*blur():.115*blur())) +
        path("M80 32H150M80 26V38M150 26V38",ink,1.4) +
        text(168,32,"14 px",12,ink,"start"),
        rect(39,5,270,143,white,7)
      ) + text(43,171,"Repair",12,ink,"start") + range(100,167,201,()=>f(2.1,8.4),blue);
      route = [[0,84,112],[1.4,100,167,1],[2.1,100,167],[8.4,301,167],[9,273,125]];
    };
    features["film-negative-converter"] = () => {
      frame = 5.2;
      const edge = () => 57 + 234 * (.12 + .88 * f(2.4, 7.4));
      const hills = (sky, far, near, sun) =>
        rect(57, 24, 234, 109, sky, 1) +
        dot(229, 60, 21, sun) +
        path("M57 98L118 51L164 89L203 74L291 108V133H57Z", "none", 0, far) +
        path("M57 112Q107 84 167 109T291 91V133H57Z", "none", 0, near);
      const perforations = y => repeat(14, i => rect(61 + 16.8 * i, y, 8, 6, white, 1));
      scene = rect(43, 6, 262, 145, "#362a28", 6) + perforations(12) + perforations(139) +
        hills("#73300f", "#b67042", "#eda573", "#411b15") +
        clip(hills("#b7dcf0", "#5988a7", "#125c52", "#f9c958"),
          rect(57, 24, () => edge() - 57, 109, white, 0)) +
        rect(() => edge() - 1, 24, 2, 109, white, 0) +
        dot(edge, 77, 7, white, ink) +
        text(44, 171, "Film base", 12, ink, "start") +
        rect(112, 160, 16, 14, "#eda573", 3) +
        range(143, 167, 154, () => f(2.4, 7.4), blue);
      route = [[0, 90, 60], [1.4, 120, 167, 1], [2.4, 85, 77, 1], [4.9, 186, 77], [7.4, 290, 77, 1], [9, 266, 165]];
    };
    features["color-match-lut"] = () => {
      frame = 5.1;
      const split = () => 39 + 263 * (.08 + .92 * f(2.1, 7.6));
      const light = ["#ffdc9d", "#f39365", "#ae5066", "#483854", "#242541"];
      const cold = ["#b6d5ed", "#a4c9d1", "#6b9caf", "#39657b", "#224356"];
      const landscape = (colors) =>
        rect(39, 6, 263, 138, colors[0], 6) +
        dot(223, 45, 23, white) +
        path("M39 80L102 34L151 78L188 46L238 91L302 52V140H39Z", "none", 0, colors[1]) +
        path("M39 74L77 53L149 108L213 67L302 83V144H39Z", "none", 0, colors[2]) +
        path("M39 97Q97 71 152 107T302 88V144H39Z", "none", 0, colors[3]) +
        path("M39 130Q112 109 165 127T302 112V144H39Z", "none", 0, colors[4]);
      scene = landscape(cold) +
        clip(landscape(light), rect(39, 6, () => split()-39, 138, white, 0)) +
        rect(() => split()-1, 6, 2, 138, white, 0) + dot(split, 78, 6, white, ink) +
        repeat(5, i => rect(39+36*i, 155, 33, 16, () => f(1+i*.6,2+i*.6) > .5 ? light[i] : cold[i], 3)) +
        text(259, 168, ".CUBE", 13, ink);
      route = [[0, 71, 71],[1.5, 99, 162, 1],[2.1, 60, 78, 1],[7.6, 302, 78],[8.7, 259, 165, 1]];
    };
    features["photo-scan-splitter"] = () => {
      frame = 5.8;
      const palettes = [
        ["#b2e4f1", "#4487a5", "#154461"],
        ["#ffddaf", "#e0825e", "#8b3e43"],
        ["#bdd9ff", "#577bac", "#252e62"],
        ["#d9ebb9", "#66a67d", "#145353"],
      ];
      scene = g(rect(61, 7, 218, 154, "#e9eff3", 4, "#b4c6cd"), null, () => 1 - f(3, 5)) +
        repeat(4, (i) => {
          const [sky, ridge, ground] = palettes[i];
          const phase = () => f(3 + i * .33, 5.5 + i * .35);
          const side = i % 2 ? 1 : -1;
          const split = () => at(170 + side * (50 + 12 * phase()) - 33 * f(6.6, 8),
            84 + (i < 2 ? -1 : 1) * (35 + 4 * phase()), 1 + .12 * phase(),
            (1 - phase()) * [-5, 4, 3, -3][i]);
          return g(
            rect(-43, -28, 86, 56, sky, 2) + dot(21, -13, 8, white) +
            path("M-43 3L-20 -18L5 3L23 -7L43 6V28H-43Z", "none", 0, ridge) +
            path("M-43 8Q-18 2 3 14T43 11V28H-43Z", "none", 0, ground) +
            g(rect(-44,-29,88,58,"none",2,"#00654c") +
              repeat(4, j => dot(j%2 ? 44 : -44, j<2 ? -29 : 29, 2.6, white, "#00654c")), null, show(1.65 + i*.35, 6.6)) +
            g(text(-32, -12, String(i+1), 12, ink), null, show(4.9 + i*.3)), split);
        }) + scanner(61, 8, 218, 150, .6, 3.3) +
        g(rect(259, 62, 65, 42, "#00674e", 6) + text(291, 88, "ZIP", 15, white), null, show(7)) +
        complete(314, 55, 8.55);
      route = [[0, 39, 98], [1, 86, 44, 1], [3, 206, 118], [4.5, 218, 118, 1],
        [6, 232, 123], [8.1, 291, 88, 1], [9, 309, 111]];
    };
    features["perspective-correction"] = () => {
      frame = 5.7;
      const point = (x, y) => {
        const k = 1 - f(3.5, 7.4);
        return [170 + x * (1 - (74 - y) * .0021 * k) + (y - 76)*.13*k, y - x*.103*k];
      };
      const shape = (pts, color, stroke="none") =>
        path(() => "M" + pts.map(p => point(...p).join(" ")).join("L") + "Z", stroke, 1.5, color);
      const corners = [[-99,25], [99,25], [99,153], [-99,153]];
      scene = rect(23, 3, 294, 171, "#d6eaf1", 6) + dot(276, 32, 19, white) +
        rect(23, 150, 294, 24, "#93b8b7", 2) +
        shape(corners, "#f8e2c7") + shape([[-103,20],[103,20],[103,31],[-103,31]], ink) +
        repeat(12, i => {
          const x = -83 + i%4 * 46, y = 42 + Math.floor(i/4)*38;
          return shape([[x,y],[x+28,y],[x+28,y+24],[x,y+24]], "#376078", white);
        }) +
        g(shape(corners, "none", "#007a58"), null, show(2.6,8)) +
        repeat(4, i => g(dot(() => point(...corners[i])[0], () => point(...corners[i])[1], 5, white, "#007557"), null, show(.55+i*.7,8))) +
        complete(295, 144, 8.1);
      route = [[0, 36, 107], [.7, 76, 35, 1], [1.4, 252, 15, 1],
        [2, 295, 142, 1], [2.7, 64, 163, 1], [4.8, 67, 157], [7.4, 71, 153], [8.3, 285, 143, 1]];
    };
    features["pdf-redactor"] = () => {
      scene = rect(15, 8, 316, 136, "#eaf1f6", 6)
        + rect(68, 17, 208, 118, "#fff", 3, "#cad5dd")
        + text(122, 39, "FIELDWORK", 12, "#126754")
        + rect(83, 46, 176, 2, "#cad5dd", 0);
      ["Name", "Email", "Total"].forEach((label, i) => {
        const y = 60 + i * 25;
        scene += text(106, y + 6, label, 10, "#516579")
          + rect(145, y - 1, 106 - 11 * i, 6, "#a3b5c5", 1);
        if (i < 2) {
          const start = 1 + 1.6 * i;
          scene += g(rect(0, 0, 116 - 11 * i, 15, "#151c25", 0),
            () => "translate(140 " + (y - 5) + ") scale(" + f(start, start + .8) + " 1)");
        }
      });
      scene += text(171, 171, () => t > 4 ? "Review export" : t > 2 ? "Cover details" : "Find personal data", 13);
      route = [[0,70,122],[1,140,55,1],[1.8,256,70,1],[2.6,140,80,1],[3.4,245,95,1],[5,170,170,1],[7,260,143]];
    };
    features["pdf-page-organizer"] = () => {
      scene = rect(15, 8, 316, 136, "#eaf1f6", 6);
      [0,1,2].forEach((i) => {
        const fill = ["#126754","#385d9d","#bc5426"][i];
        let sheet=rect(0,0,78,104,"#fff",4,"#cedbe3")
          + rect(10,12,56,8,fill,1) + text(39,54,String(i+1),23,fill);
        for(let j=0;j<3;j++) sheet+=rect(10,67+j*9,52-6*j,3,"#a3b4c6",1);
        scene+=g(sheet,()=> "translate("+(39+i*95+(i===1?95:i===2?-95:0)*f(1,3))+" "+(24+(i===1?-12:i===2?12:0)*(f(.6,1)-f(3,3.5)))+")",()=> i===1?1-f(5,6):1);
      });
      scene+=text(171,173,()=> t>6?"Save PDF":t>3?"Remove page":"Reorder pages",13);
      route=[[0,158,121],[1,170,65,1],[3,266,65,1],[5,269,112,1],[7,176,174,1]];
    };
    features["pdf-to-text"] = () => {
      frame = 6.1;
      const widths = [78, 90, 62, 85, 71, 87, 45];
      scene = rect(31, 18, 116, 151, "#e3ebf0", 5) + rect(24, 12, 116, 150, white, 5, "#a9bfce") +
        rect(36, 22, 43, 20, "#b03939", 3) + text(57, 36, "PDF", 12, white) +
        repeat(7, i => rect(37, 55 + i * 13, widths[i], 4, "#677f93", 1)) +
        scanner(30, 47, 103, 97, .7, 3.8) +
        g(rect(197, 13, 128, 148, "#f4f8fb", 6, "#c1d5df") +
          text(213, 35, "Field notes", 15, ink, "start") +
          repeat(7, i => rect(213, 48 + i * 11, () => widths[i] * f(2.4 + i * .48, 3.2 + i * .48), 4, "#187760", 1)),
          null, show(1.8)) +
        repeat(5, i => g(rect(0, 0, 32, 5, "#06a37a", 2),
          () => at(between(84, 202, 2+i*.5, 3.4+i*.5), 54+i*14), show(2+i*.5, 3.2+i*.5))) +
        g(rect(208, 129, 104, 24, "#006950", 4) + text(260, 145, "Word / TXT", 12, white), null, show(5.9)) +
        complete(313, 133, 8);
      route = [[0, 36, 29], [1, 64, 34, 1], [3, 112, 116], [5.4, 241, 91], [7.3, 263, 142, 1], [9, 292, 155]];
    };
    features["image-to-text"] = () => {
      frame = 5.8;
      const ticket = rect(32, 19, 118, 138, white, 3, "#abbdc5") +
        text(91, 42, "RECEIPT", 14, ink) +
        repeat(4, i => rect(44, 57+i*16, 44+i*3, 4, "#83959e", 1) + rect(111, 57+i*16, 25, 4, ink, 1)) +
        path("M44 122H137", ink, 1) + text(91, 144, "Total  24.00", 13, ink);
      scene = rect(15, 5, 152, 166, "#d7e8ee", 5) +
        g(ticket, () => "rotate(" + between(-8, 0, .6, 2) + " 91 85)") +
        scanner(27, 17, 132, 142, 1.8, 4.6) +
        g(rect(188, 12, 134, 153, "#f6faf9", 6, "#b9d7ce") + text(255, 36, "Local OCR", 14, ink), null, show(2.6)) +
        repeat(4, i => g(text(200, 61+i*18, ["Prints", "Frame", "Paper", "Delivery"][i], 12, ink, "start") +
          text(310, 61+i*18, ["12.00", "6.00", "4.00", "2.00"][i], 12, ink, "end"),null,show(3+i*.65))) +
        g(rect(195, 126, 120, 24, "#006950", 4) + text(255,142,"Total  24.00",13,white),null,show(6)) +
        complete(310, 133, 8.1);
      route = [[0, 30, 99], [1.4, 89, 63, 1], [3.2, 130, 128], [5.7, 217, 114], [7.8, 265, 142, 1], [9.2, 313, 157]];
    };
    features["photo-culling"] = () => {
      frame = 5.1;
      const burst = (x, offset) =>
        rect(x, 16, 148, 117, "#b7dce9", 5) +
        dot(x + 108, 42, 15, "#fffedf") +
        path(`M${x} 82l48 -50 38 39 24 -13 38 28v41h-148Z`, "none", 0, "#7fa3ba") +
        path(`M${x} 96q41 -31 76 -11t72 -1v49h-148Z`, "none", 0, "#156573") +
        dot(x + 65 + offset, 66, 14, "#f2b470") +
        path(`M${x+51+offset} 66q-1 -19 15 -18t13 16l-16 -7Z`, "none", 0, ink) +
        path(`M${x+33+offset} 133v-22q0 -26 32 -26t32 26v22Z`, "none", 0, "#e68639") +
        g(rect(x+43+offset, 40, 44, 47, "none", 3, white), null, () => f(2,3)) +
        scanner(x+29, 28, 90, 91, 2.1, 4.4);
      scene = burst(16, 0) + burst(176, 6) +
        g(text(89, 154, "Detail 48", 13, ink) + text(249, 154, "Detail 82", 13, ink), null, () => f(3,4.4)) +
        g(rect(173, 13, 154, 123, "none", 6, "#00765a") +
          repeat(5, i => dot(226+i*12, 168, 4, "#cc8e27")), null, () => f(5.2,6)) +
        complete(303, 34, 6.4);
      route = [[0, 26, 118],[1.5, 75, 59, 1],[3.2, 252, 65, 1],[4.7, 86, 149],[5.6, 252, 149, 1],[7.2, 303, 39, 1],[9, 304, 108]];
    };
    features["focus-stacking"] = () => {
      frame = 5.6;
      const sweep = () => 42 + 260 * f(2.1, 8.4);
      const petals = (cx,cy,r,color) => repeat(8, i =>
        dot(cx + Math.cos(i*Math.PI/4)*r,cy + Math.sin(i*Math.PI/4)*r,r*.53,color)
      ) + dot(cx,cy,r*.73,"#efbb42");
      const garden = petals(96,82,21,"#f3a1b7") + petals(177,59,25,"#98b4e2") + petals(250,94,19,"#d3aeec");
      scene = rect(38,6,272,140,"#e9f3f1",8) +
        path("M96 82V145 M177 59V145 M250 94V145","#42987c",3) +
        repeat(3, i => g(garden, () => at((i-1)*9*(1-f(1.5,4)),(i-1)*4*(1-f(1.5,4))),
          () => i===1 ? .40+.6*f(3,5) : .28*(1-f(3,5)))) +
        repeat(3, i => g(rect([55,131,213][i],[41,13,57][i],[82,92,74][i],[82,92,74][i],"none",7,blue),
          null, () => f(3+i,4+i) * (1-f(7,8)))) +
        text(42,168,"Stack",12,ink,"start") + range(100,164,195,()=>f(2,7),blue);
      route = [[0,88,88],[2,101,164,1],[4,177,57],[6,248,98],[7,294,164,1],[9,184,74]];
    };
    features["star-trail-stacking"] = () => {
      frame = 5.2;
      const sweep = () => 0.02 + f(1.9, 8.5) * 2.5;
      const stars = repeat(102, (i) => {
        const r = 6 + ((i * 41) % 153),
          start = i * 2.399;
        const coord = (a) => `${179 + Math.cos(a) * r} ${53 + Math.sin(a) * r}`;
        return path(
          () => `M${coord(start)}A${r} ${r} 0 0 1 ${coord(start + sweep())}`,
          ["#ffddae", "#99daff", "#f7f7fb"][i % 3],
          i % 4 === 0 ? 1.35 : 0.8,
        );
      });
      scene =
        clip(
          rect(39, 5, 270, 142, "url(#pt-dark)") +
            stars +
            path("M39 129 70 95 108 123 154 103 204 133 251 81 309 129V149H39Z", "none", 0, "#111b34") +
            use("trees", 39, -9, 1.125),
          rect(39, 5, 270, 142, white, 7),
        ) +
        text(40, 172, () => Math.round(1 + 119 * f(1.1, 7.6)) + " frames", 12, ink, "start") +
        range(127, 168, 178, () => f(1.1, 7.6), blue);
      route = [
        [0, 58, 114],
        [1.1, 127, 166, 1],
        [7.6, 305, 166],
        [9, 313, 122],
      ];
    };
    features["depth-motion-studio"] = () => {
      const phase = () => Math.sin((Math.PI * 2 * t) / 5);
      scene =
        clip(
          g(use("sky", -145, -86, 1.22), () => at(174 + phase() * 4, 79)) +
            g(use("ridge", -142, -83, 1.18), () => at(174 + phase() * 15, 85)) +
            g(use("trees", -161, -93, 1.34), () => at(174 + phase() * 36, 106)),
          rect(53, 8, 242, 141, white, 6),
        ) +
        path("M56 161v14l12-7Z", teal, 1, teal) +
        range(80, 168, 149, () => t / 10) +
        text(267, 172, () => choose("MP4", "WebM", "GIF"), 13, teal);
      route = [
        [0, 113, 108],
        [0.8, 59, 165, 1],
        [3, 192, 116],
        [7.2, 266, 166, 1],
        [9, 314, 128],
      ];
    };
    function award(color, title, name) {
      return (
        paper(0, 0, 218, 134) +
        rect(6, 6, 206, 122, "none", 1, color, 2) +
        path("M8 8h56L8 33ZM210 126h-56l56-25Z", color, 1, color) +
        path("M85 20h48M42 87h134M32 111h50M136 111h50", "#c48a32", 1) +
        text(109, 40, title, 14, color, "middle", 700, { "font-family": "Georgia,serif" }) +
        text(109, 55, "PRESENTED TO", 8, muted) +
        text(109, 77, name, 20, ink, "middle", 500, {
          "font-family": "Georgia,serif",
          "font-style": "italic",
        }) +
        dot(109, 108, 12, "#f3be60", "#ba7421") +
        text(109, 112, "★", 13, ink) +
        text(56, 121, "Director", 8) +
        text(162, 121, "Chair", 8)
      );
    }
    features["business-card-maker"] = () => {
      const name = () => choose("Aria Ellis", "Noah Lee", "Kai Patel");
      const flip = () => f(4.9, 5.65);
      const front =
        rect(0, 0, 224, 128, ink, 5) +
        text(18, 70, () => name().slice(0, Math.floor(11 * f(1.8, 4.2))), 21, white, "start") +
        text(18, 89, "Design Studio", 10, white, "start") +
        repeat(9, i =>
          g(path("M-40 0C-40-18 40-18 40 0S-40 18-40 0Z", "#c6fa63", 1.5), at(172, 64, 1, i * 20))
        );
      const back =
        rect(0, 0, 224, 128, "#c6fa63", 5) +
        text(17, 54, name, 17, ink, "start") +
        text(17, 73, "Creative director", 10, ink, "start") +
        text(17, 96, "studio.example", 10, ink, "start") +
        g(
          rect(0, 0, 68, 68, white, 2) +
            repeat(225, i => (i * 37 + i * i) % 13 < 6 ? rect(4 + (i % 15) * 4, 4 + Math.floor(i / 15) * 4, 4, 4, ink, 0) : "") +
            [[4, 4], [44, 4], [4, 44]].map(([x, y]) => rect(x, y, 20, 20, ink, 0) + rect(x+4,y+4,12,12,white,0) + rect(x+8,y+8,4,4,ink,0)).join(""),
          () => at(193 - 54 * f(6.2, 8.2), 94 - 64 * f(6.2, 8.2), 0.4 + 0.6 * f(6.2, 8.2)),
          show(5.9)
        );
      scene = g(g(front, null, () => flip() < 0.5 ? 1 : 0) + g(back, null, () => flip() >= 0.5 ? 1 : 0),
        () => 'translate(174 13) scale(' + Math.abs(1 - 2 * flip()) + ' 1) translate(-112 0)') +
        chip(111, 150, 126, "Business card");
      route = [[0, 45, 160], [1, 167, 161, 1], [2, 91, 78, 1], [4.5, 276, 137, 1], [6, 265, 117, 1], [8.2, 230, 77], [9, 167, 160, 1]];
    };
    features["certificate-maker"] = () => {
      const name = () => choose("Maya Lee", "Alex Reed", "Sam Rivera");
      scene =
        g(
          award("#153955", "Certificate of Merit", () => name().slice(0, Math.floor(12 * f(1.5, 4)))),
          at(65, 7),
        ) +
        g(border(97, 65, 154, 26, blue), null, show(0.8, 4.1)) +
        g(rect(43, 153, 51, 20, ink), null, show(3.55, 4.8)) +
        g(signature, () => at(46 + 53 * f(5, 7), 155 - 56 * f(5, 7), 0.72), show(4, 6.7)) +
        g(
          path("M0 19Q17-6 18 4T8 16T23 12Q18 30 36 4Q23 23 41 12L56 10", blue, 1.8),
          at(99, 99, 0.72),
          show(6.85),
        ) +
        chip(115, 151, 116, "Recipients") +
        text(267, 167, () => `${(cycle % 3) + 1} / 3`);
      route = [
        [0, 281, 147],
        [1, 160, 75, 1],
        [4, 192, 82],
        [5, 69, 162, 1],
        [7, 119, 108],
        [8.3, 168, 160, 1],
        [9, 275, 134],
      ];
    };

    features["aerozone-gunnership"] = () => {
      frame = 2.1;
      const terrain = (front) =>
        repeat(26, (i) => {
          const x = i * 24,
            h = 10 + ((i * (front ? 19 : 13)) % 29);
          return (
            rect(x, 150 - h, 23, h, front ? "#183849" : "#527587", 1) +
            repeat(3, (j) => rect(x + 4 + j * 6, 155 - h, 3, 3, (i + j) % 3 ? "#8cacaf" : "#ffcf7b", 0))
          );
        });
      const craft =
        path("M-18 2L-85-8 -94-23 -100-23 -96 0 -88-1 -20 12Z", ink, 1, "#315763") +
        path("M-18 11l-4 13m41-14 6 14M-34 24h66l6-4M0-11v-14", ink, 3) +
        path("M-34-1Q-29-14-14-14H11Q27-14 42 3Q46 14 26 16H-15Q-34 12-34-1Z", ink, 2, "#2c555e") +
        path("M14-10Q28-8 37 3H14ZM-1-10H10V3H-1Z", ink, 1, "#a2daf1") +
        rect(-21, -9, 14, 11, ink, 2) +
        path("M-32 4L-7 9H37", gold, 3) +
        dot(-92, -6, 8, "none", ink) +
        g(path("M-10 0H10M0-10V10", ink, 2), () => at(-92, -6, 1, t * 410)) +
        path(() => `M${-76 * Math.cos(t * 5)}-24H${76 * Math.cos(t * 5)}`, ink, 3) +
        path(() => `M${-76 * Math.sin(t * 5)}-24H${76 * Math.sin(t * 5)}`, ink, 1.4);
      scene =
        clip(
          use("sky", 5, -5, 1.36) +
            g(terrain(false), () => at(-t * 6, -11)) +
            g(terrain(true), () => at(-t * 24, 0)) +
            repeat(3, (i) =>
              g(
                path("M0 11v16", white, 2) +
                  dot(0, 0, 11, () => (Math.floor(t / 3.34) === i ? teal : ink), white) +
                  text(0, 4, "ABC"[i], 12, white),
                () => at(94 + i * 96 - 8 * t, 112 + 5 * (i % 2)),
              ),
            ) +
            g(craft, () => at(129 + 100 * f(0, 9), 58 + 5 * Math.sin(t * 1.9), 1.05, 3 * Math.sin(t * 1.3))) +
            path("M43 31V17H57M291 17H305V31M43 124V138H57M291 138H305V124", white, 2),
          rect(32, 6, 284, 144, white, 8),
        ) +
        text(174, 174, () => `District ${"ABC"[Math.min(2, Math.floor(t / 3.34))]}   /   Air patrol`, 13, ink);
    };
    features["qr-generator"] = () => {
      // Fixed QR for the public homepage, rendered once using the project's QR encoder.
      const bits =
          "1111111001011001110110111111110000010010100000010001000001101110101110101010000010111011011101011010000111100101110110111010100101110111101011101100000101111111111000010000011111111010101010101010111111100000000101111010010000000000101111100000101101001011111001101100011111001101111111000111011011100010000110101010000010010011011001010000011110100011001011100000110000010110011111100001001110111101110001011111110101011111000111011000001000000001101000101110001000000111101010110100100001100101010001010000111111111101011010011011111000000010101010010001001100100101001101000010101111101110000010101111101110000000011110111011010001111111111110000111111101101011100100000101110110101111000100011011101010011011000011111011110111010110101011011000001100101110101010110000110111111101000001000111000100010101101011111110100001001011011011100",
        n = Math.sqrt(bits.length);
      const modules = repeat(bits.length, (i) =>
        bits[i] === "1" ? `M${i % n} ${Math.floor(i / n)}h1v1h-1Z` : "",
      );
      const url = "photozonegraphy.com";
      scene =
        paper(11, 39, 158, 108) +
        label(22, 61, "Website") +
        rect(19, 69, 142, 29, "#eef4f7") +
        text(24, 87, () => url.slice(0, Math.round(url.length * f(0.75, 3))), 12, ink, "start") +
        [ink, teal, "#674195"].map((color, i) => dot(32 + i * 26, 123, 9, color)).join("") +
        chip(104, 111, 55, "Create") +
        paper(182, 21, 156, 144) +
        g(
          path(modules, "none", 0, () => (t < 5 ? ink : t < 7 ? teal : "#674195")),
          at(202, 35, 116 / n),
          show(3.5),
        );
      route = [
        [0, 20, 121],
        [0.75, 54, 81, 1],
        [3.5, 125, 121, 1],
        [5, 58, 122, 1],
        [7, 84, 122, 1],
        [9, 282, 150],
      ];
    };
    features["json-workbench"] = () => {
      scene=rect(34,8,280,144,"#102738",7);
      const formatted=()=>f(1.1,3);
      scene+=text(50,32,"{",15,"#ffffff");
      ["id","active","limit","region"].forEach((key,i)=>{
        const y=51+i*21;
        scene+=g(text(0,0,'"'+key+'":',12,"#83cdff")+text(83,0,()=>i===2&&f(3.9,4.5)>.5?"50":["104,","true,","20",'"EU"'][i]+(i===2?",":""),12,"#80e3c3"),()=>"translate("+(50+18*formatted())+" "+y+")");
      });
      scene+=text(50,139,"}",15,"#ffffff")+g(label(218,94,"Updated"),null,()=>f(4.1,4.5));
      scene+=label(40,176,"Format")+label(148,176,"Diff")+label(242,176,"Copy");
      route=[[0,58,42],[1.3,70,169,1],[3.9,160,169,1],[5,168,93],[7,260,169,1]];
    };
    features["csv-cleaner"] = () => {
      scene=rect(34,8,280,145,"#edf4f8",6)+rect(42,15,264,25,"#16495a",4)+text(54,32,"CONTACT",11,"#fff")+text(212,32,"CITY",11,"#fff");
      const progress=()=>f(3.6,5.1);
      ["Avery","Morgan","Avery","Kai"].forEach((name,i)=>{
        const row=rect(42,0,264,24,i===2?"#ffe3cf":"#fff",2)+text(54,16,name,12,"#18384a")+text(212,16,["London","Cairo","London","Oslo"][i],12,"#18384a");
        scene+=g(row,()=>"translate("+(i===2?32*progress():0)+" "+(43+i*26-(i===3?26*progress():0))+")",()=>i===2?1-progress():1);
      });
      scene+=label(37,176,"Merge")+label(142,176,"Clean")+label(257,176,"Save");
      route=[[0,58,40],[1,65,169,1],[2,138,98],[3.6,163,169,1],[5,116,114],[7,272,169,1]];
    };
    features["text-redactor"] = () => {
      scene = rect(15, 8, 316, 137, "#eaf1f6", 6)
        + rect(35, 21, 276, 109, "#fff", 4, "#cad5dd")
        + text(106, 41, "SUPPORT TICKET", 11, "#116650");
      ["Alex", "a@example.org", "192.0.2.1"].forEach((label, i) => {
        const y = 60 + i * 25, start = 1 + .9 * i;
        scene += text(80, y + 3, ["Name", "Email", "IP"][i], 11, "#536678")
          + g(text(197, y + 3, label, 12), () => "translate(0 0)", () => 1-f(start, start+.35))
          + g(rect(127, y-11, 140, 19, "#d3f2e6", 3) + text(197,y+3,["[TERM_1]", "[EMAIL_1]", "[IP_1]"][i], 12, "#065641"),
            () => "translate(0 0)", () => f(start,start+.35));
      });
      scene += text(171,171,()=>t>4?"Copy result":t>1?"Replace details":"Paste text",13);
      route = [[0,80,135],[1,186,60,1],[2,202,84,1],[3,168,110,1],[5,177,170,1],[7,260,150]];
    };
    features["bill-splitter"] = () => {
      scene = rect(15, 8, 316, 137, "#eaf1f6", 6) + rect(40, 21, 266, 108, "#fff", 3)
        + text(170, 42, "DINNER", 12, "#126754");
      ["Maya", "Noah", "Alex"].forEach((label, i) => {
        const y = 60 + i * 24;
        scene += text(86, y, label, 12)
          + g(rect(125, y-9, 96, 9, "#147a65", 3), () => "translate(125 0) scale(" + f(.5+i, .9+i) + " 1) translate(-125 0)")
          + text(267, y, () => t > i + 1 ? "$20" : "…", 12);
      });
      scene += text(171, 171, () => t > 4 ? "Settle up" : "Split $60", 13);
      route = [[0,56,134],[2,160,63,1],[3,185,94],[5,170,170,1],[7,240,120]];
    };
    features["text-diff"] = () => {
      scene=rect(30,8,142,144,"#edf3f7",5)+rect(178,8,142,144,"#edf3f7",5);
      scene+=label(41,29,"Original")+label(190,29,"Revised");
      for(let i=0;i<6;i++){
        const y=40+i*18,changed=i===1||i===4;
        for(let col=0;col<2;col++){
          const x=40+col*148;
          scene+=rect(x,y+4,changed?col?100:70:110-i*6,6,"#93acbc",2);
          if(changed)scene+=g(rect(x-4,y,129,14,col?"#bef0d6":"#ffd3ca",2)+rect(x,y+4,col?100:70,6,col?"#0e7a57":"#ad4641",2),null,()=>f(1,2.2));
        }
        if(changed)scene+=g(rect(36,y,129,14,"#bef0d6",2)+rect(40,y+4,100,6,"#0e7a57",2),null,()=>f(i===1?3:4.6,i===1?3.5:5.1));
      }
      scene+=label(43,176,"Compare")+label(158,176,"Use B")+label(259,176,"Save");
      route=[[0,60,44],[1,70,169,1],[3,265,64,1],[4.6,262,119,1],[5.8,175,169],[7.4,277,169,1]];
    };
    features["meeting-planner"] = () => {
      scene=rect(28,5,292,146,"#eef4f8",6);
      const shift=()=>Math.round(4*f(1,4));
      ["London","Dhaka","Tokyo"].forEach((city,i)=>{
        const y=31+i*46;
        scene+=dot(55,y,16,"#fff","#518697")+label(80,y+4,city);
        scene+=g(path("M0 0V-11M0 0V-8","#164b65",2),()=>"translate(55 "+y+") rotate("+(30*([7,13,16][i]+shift()))+")");
        scene+=path("M55 "+y+"v-12","#139678",1.3)+text(234,y+4,()=>String([7,13,16][i]+shift()).padStart(2,"0")+":00",14,"#163652");
        scene+=rect(80,y+10,200,4,"#cfdee7",2)+rect(80+(2-i)*34,y+10,110,4,"#5fc4a5",2);
      });
      scene+=g(rect(0,12,6,128,"#2159b9",2),()=>"translate("+(100+18*shift())+" 0)");
      scene+=label(35,176,"Cities")+label(139,176,"Find time")+label(256,176,"Save");
      route=[[0,50,120],[1,110,55,1],[4,173,55,1],[5,162,168,1],[7,276,169,1]];
    };
    features["flashcard-studio"] = () => {
      scene = rect(44,12,260,132,"#d2e0ed",8)+rect(44,6,260,132,"#f4f9ff",8);
      for(let i=0;i<5;i++)scene+=path("M44 "+(30+22*i)+"h260","#dce9f6",1);
      scene+=path("M65 6v132","#dca8a8",1);
      scene+=g(label(79,25,"Spanish")+text(114,73,()=>"La biblioteca",18,"#203e65"),null,()=>1-f(2.3,2.65));
      scene+=g(label(79,25,"Answer")+text(137,73,()=>"Library",20,"#006c55"),null,()=>f(2.6,3));
      scene+=rect(114,95,120,30,"#006c55",5)+text(133,115,()=>f(2.4,3)<1?"Flip card":f(5,5.2)<1?"Good":"In 3 days",13,"#fff");
      scene+=label(45,174,"Review")+range(112,170,126,()=>.4+.2*f(5,5.5))+text(257,174,()=>f(5,5.5)<1?"2 / 5":"3 / 5");
      route=[[0,79,83],[2.3,181,110,1],[4,219,72],[5,167,107,1],[7,222,170],[8.4,258,170]];
    };
    features["grade-calculator"] = () => {
      scene = rect(22,6,304,136,"#eef5fa",7)+rect(179,15,138,118,"#12374a",5);
      const score=()=>Math.round(60+35*f(2,6));
      ["Average","Final weight","Target"].forEach((v,i)=>{
        scene+=label(33,31+i*40,v)+rect(122,16+i*40,46,24,"#fff",4);
        scene+=text(130,32+i*40,()=>Math.round([80,30,83][i]*f(i*.55,i*.55+.6))+"%",12,"#203e65");
      });
      scene+=text(192,43,()=>"Course grade",13,"#fff")+text(192,82,()=>(56+score()*.3).toFixed(1)+"%",26,"#99f6d1");
      scene+=text(192,110,()=>score()>=90?"Target met":"Need 90% on final",12,"#fff");
      scene+=label(25,174,"Final exam")+range(108,170,158,()=>score()/100)+text(277,174,()=>score()+"%");
      route=[[0,144,32,1],[.65,146,68,1],[1.5,143,114,1],[2,203,171,1],[6,259,171,1],[8,231,81]];
    };
    features["study-planner"] = () => {
      scene=rect(24,5,300,140,"#edf3f8",8);
      const topics=["Biology","Maths","History"];
      ["Mon","Tue","Wed"].forEach((day,i)=>{
        const x=33+i*97;
        scene+=label(x+29,25,day);
        for(let j=0;j<3;j++){
          const y=34+j*35, n=(i+j)%3, delay=.35+i*.95+j*.3;
          scene+=g(rect(x,y,88,29,"#fff",4)+rect(x+4,y+5,4,19,["#0c7866","#345cb1","#9e4b21"][n],2)+label(x+13,y+19,topics[n]),null,()=>f(delay,delay+.42));
          const start=4+i*.95+j*.28;
          scene+=g(rect(x,y,88,29,"#dcf5e9",4)+label(x+27,y+19,"Done")+path("M"+(x+8)+" "+(y+14)+"l4 4 7-8","#087058",2),null,()=>f(start,start+.2));
        }
      });
      scene+=label(27,174,"Progress")+range(108,170,150,()=>f(4,6.7))+text(272,174,()=>Math.round(9*f(4,6.7))+" / 9");
      route=[[0,60,51],[2,175,80,1],[3,265,123],[4,75,46,1],[4.6,69,112,1],[5,165,45,1],[5.7,174,114,1],[6,264,43,1],[6.65,272,117,1],[8,222,168]];
    };
    features["api-key-generator"] = () => {
      frame = 5.5;
      const sample = "DEMO-X4n3rQ4Bg7V9asMP";
      scene =
        paper(34, 14, 280, 154) +
        label(49, 38, "Key length") +
        repeat(3, (i) =>
          chip(
            134 + i * 55,
            22,
            49,
            ["16", "32", "64"][i],
            () => (i === (t > 1 ? 2 : 0) ? teal : "#ecf2f6"),
            () => (i === (t > 1 ? 2 : 0) ? white : ink),
          ),
        ) +
        rect(49, 60, 250, 45, ink, 6) +
        text(
          61,
          87,
          () =>
            t < 3
              ? "Ready"
              : t < 7
                ? sample.slice(0, Math.floor(f(3, 4.8) * sample.length)) + "…"
                : "Key cleared",
          14,
          "#99f0ce",
          "start",
          650,
          { "font-family": "monospace" },
        ) +
        chip(50, 119, 110, "Generate") +
        chip(169, 119, 63, "Clear", ink) +
        text(271, 135, "Demo", 11, muted);
      route = [
        [0, 104, 116],
        [1, 266, 31, 1],
        [3, 99, 128, 1],
        [5.5, 236, 86],
        [7, 197, 129, 1],
        [9, 294, 73],
      ];
    };
    if (!features[id]) return null;
    features[id]();

    const story = stories[id];
    const inset =
      {
        "bg-remover": 32,
        "bg-blur": 32,
        "content-aware-fill": 32,
        "mesh-warping": 32,
        "seam-carving": 25,
        watermark: 32,
        "saliency-map-generator": 32,
        "color-palette-extractor": 32,
        "exif-extractor": 6,
        "image-forensics": 32,
        "depth-map-generator": 32,
        "passport-photo": 17,
        "median-stacking": 15,
        "astrophotography-noise-reducer": 24,
        "milky-way-stacker": 24,
        "ai-light-pollution-remover": 24,
        "ai-image-enhancer": 24,
        "ai-motion-blur-remover": 24,
        "focus-stacking": 24,
        "star-trail-stacking": 24,
        "pdf-to-image": 16,
        "image-to-pdf": 12,
        "text-case-converter": 16,
        "certificate-maker": 32,
        "aerozone-gunnership": 22,
        "depth-motion-studio": 32,
        "api-key-generator": 20,
      }[id] || 0;
    const stageWidth = 348 - inset * 2;
    host.innerHTML = `<svg viewBox="${inset} 0 ${stageWidth} 190" aria-hidden="true" focusable="false">${scene}${detail()}${cursor()}</svg>
<span class="pz-caption" aria-hidden="true"><b hidden></b><span></span></span><span class="pz-track" aria-hidden="true"></span>`;
    const caption = host.querySelector(".pz-caption"),
      words = caption.querySelector("span"),
      flag = caption.querySelector("b"),
      track = host.querySelector(".pz-track");
    let lastLabel = "";
    function describeFrame(poster) {
      const entry = story[poster ? 0 : t < 2.85 ? 1 : t < 6.35 ? 2 : 3].replace(
        "{format}",
        choose("JPG", "PNG", "WebP"),
      );
      if (entry !== lastLabel) {
        flag.hidden = !entry.startsWith("*");
        flag.textContent = flag.hidden ? "" : "AI";
        words.textContent = entry.replace(/^\*/, "");
        lastLabel = entry;
      }
      track.style.transform = `scaleX(${poster ? 0 : t / 10})`;
    }

    for (const node of host.querySelectorAll("[data-track]")) {
      const attrs = bindings[+node.dataset.track];
      node.removeAttribute("data-track");
      for (const [name, value] of attrs) {
        let previous;
        updates.push(() => {
          const next = value();
          if (previous === next) return;
          previous = next;
          if (name === "_") node.textContent = next;
          else node.setAttribute(name, next);
        });
      }
    }
    return {
      poster: frame,
      draw: (seconds, poster = false, manual = false) => {
        still = poster || manual;
        cycle = Math.floor(seconds / 10);
        t = seconds % 10;
        for (const update of updates) update();
        describeFrame(poster);
      },
    };
  }
  // A single timeline drives the active card. Hover, focus and taps share the same clock.
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let current, animation;
  function stop() {
    if (!current) return;
    cancelAnimationFrame(animation);
    current.button.setAttribute("aria-pressed", "false");
    current.draw(current.poster, true);
    current = null;
  }
  function play(item) {
    stop();
    current = item;
    const start = performance.now();
    let last = -100;
    item.button.setAttribute("aria-pressed", "true");
    function tick(now) {
      if (current !== item) return;
      if (now - last >= 1000 / 60 - 1) {
        last = now;
        item.draw(((now - start) / cycleMs) * 10);
      }
      animation = requestAnimationFrame(tick);
    }
    tick(start);
  }
  const observer =
    typeof IntersectionObserver === "function"
      ? new IntersectionObserver((entries) => {
          for (const e of entries) if (!e.isIntersecting && e.target === current?.button) stop();
        })
      : null;
  for (const card of root.querySelectorAll("article[data-preview]")) {
    const button = card.querySelector(".pzd-demo");
    const item = { button };
    const name =
      card.querySelector("h3").textContent.trim() +
      ". " +
      stories[card.dataset.preview]?.[0].replace("*", "AI ");
    const scene = createScene(button, card.dataset.preview);
    if (!scene) continue;
    item.draw = scene.draw;
    item.poster = scene.poster;
    item.draw(item.poster, true);
    button.hidden = false;
    observer?.observe(button);
    let step = 0;
    const describe = () => {
      button.setAttribute(
        "aria-label",
        reduced.matches ? "Next preview step for " + name : "Animate " + name + " preview",
      );
      if (reduced.matches) button.removeAttribute("aria-pressed");
      else button.setAttribute("aria-pressed", "false");
    };
    describe();
    reduced.addEventListener("change", () => {
      stop();
      describe();
      item.draw(item.poster, true);
    });
    card.addEventListener("pointerenter", (e) => {
      if (e.pointerType === "mouse" && !reduced.matches) play(item);
    });
    card.addEventListener("pointerleave", (e) => {
      if (e.pointerType === "mouse" && current === item) stop();
    });
    button.addEventListener("click", () => {
      if (reduced.matches) {
        const frames = [0.6, 3, 5, 8.4];
        item.draw(frames[step % 4] + 10 * Math.floor(step / 4), false, true);
        step++;
      } else if (current === item) stop();
      else play(item);
    });
    button.addEventListener("blur", () => {
      if (current === item) stop();
    });
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") stop();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
  });
  window.addEventListener("pagehide", stop);
  root.querySelector("form").addEventListener("input", stop);
})();
