# EXIF Photo Border Generator

[Standalone editor](https://opensource.photozonegraphy.com/exif-photo-border/) · [Website edition](https://photozonegraphy.com/tools/exif-photo-border)

## Using the editor

1. Add or drop photographs, or paste an image. The first import replaces the Earthrise example. JPEG, PNG, WebP, AVIF, GIF and BMP support depends on your browser. Animated sources use one frame. For unsupported formats, develop a JPEG first. Conversion can strip EXIF, so copy your camera settings before converting.
2. Pick a frame or sample a color from the photo. Use Split for camera and exposure columns. Text scales down to fit the caption strip. Increase the height if needed. Check contrast manually, especially on transparent frames.
3. In EXIF, choose visible fields for the batch. Values and overrides are per photograph. Empty fields are skipped. Show empty fields to enter your own title, location or missing camera data. Restore values resets the current photograph. Camera only hides personal data and custom text.
4. Effects, crop, layout and branding apply to all photos. Before effects temporarily hides color adjustments in the preview only. Use Brand for a caption logo or text watermark. Save style writes a portable JSON file with layout, crop and effects. It excludes the source, logo, caption values, field selection and watermark text.
5. Download JPG is a shortcut for the current image. Export offers current or all photos. Multiple images use ZIP. JPG and PDF flatten transparency onto white. Choose PNG or supported WebP for transparency. Photo size PDF pages use 300 pixels per inch. A4, Letter and six-up A4 contact sheets fit rendered images into the printable area. PDF captions are part of each raster image. TXT, CSV and JSON contain checked nonempty details and a photo number. Potential formula prefixes are quoted with a leading apostrophe in CSV.

## Privacy and limits

The standalone tool reads its own image, scripts and fonts. The website also includes navigation, analytics and account services. Only Save to Cloud requests an upload of the chosen export. Selected fields become visible in rendered pixels and reports. The original EXIF block is not copied. Review the whole batch before sharing. Hidden fields can still appear in your own text or in the photograph. No session or source files are saved by this tool.

Up to 16 files, 40 MB each, 160 MB combined. Images above 48 MP or beyond an 8:1 aspect ratio are rejected after decode. Full size is bounded by 8192 pixels on the longest edge and 24 MP including borders. The preview uses a smaller working image. Contact sheets use up to 1500 pixels per frame. Grain varies with resolution. Large batches can exhaust browser memory. Use a smaller output size or fewer files on phones.

## Local development

Run `node exif-photo-border/bin/serve.mjs` from the repository root. Open http://127.0.0.1:43819/. No install is required. Use a recent browser with createImageBitmap, Canvas 2D roundRect, FontFace and ResizeObserver. Deploy the complete directory including vendor and fonts. The website edition requires cross-origin access to project fonts and the example image.

Run `node --test exif-photo-border/tests/core.cjs`. For browser checks, use a JPEG with GPS, a PNG without metadata and two different aspect ratios. Verify orientation and caption visibility, change effects, cycle through previews, export the batch to ZIP and a PDF contact sheet, and check text downloads before sharing.

The original code is MIT licensed. [Third-party notices](THIRD_PARTY_NOTICES.md) cover bundled libraries, fonts and the example photograph.
