# Multi-Size Photo Exporter

[Use the standalone exporter](https://opensource.photozonegraphy.com/multi-size-photo-exporter/) · [Open on PhotoZone Graphy](https://photozonegraphy.com/tools/multi-size-photo-exporter)

Prepare a gallery, social crops and print-sized files in one pass. Up to 20 still photos and eight versions per photo. Each version has independent dimensions, framing, format, quality and background settings.

![A butterfly framed for four sizes](preview.png)

## Workflow

1. Drop, paste or choose JPEG, PNG, WebP or browser-supported AVIF files. The first successful import replaces the example. Click a thumbnail to switch photos.
2. Select an export size. In Fill mode, click or drag on the subject. Keyboard users can focus the photo and use arrows or Shift with arrows. The marker is the preferred center. Crops stay inside the image and move the subject off center near an edge. Increase zoom to crop more tightly.
3. Choose **Adjust only this size** before changing a crop independently. Unchecking it restores the shared crop for this photo. Fit and Pad use the full image.
4. Check **Export preview** to see the browser-encoded version at screen scale and its actual byte size. The small cards preview framing. Use **Save version** for the current file or **Download ZIP** for all versions, one photo or one size across the set.
5. **Reusable size sets** stores one configuration in this browser, including folder labels. Loading or resetting sizes replaces individual size overrides after confirmation.

## Framing and limits

- **Fill** crops to exact pixel dimensions. An up arrow warns when the crop needs enlargement.
- **Fit** preserves the full photo inside the selected bounding box. Enlargement is optional.
- **Pad** centers the full photo in an exact frame. Use a matte color or enable transparent margins for PNG or WebP.
- The 18 starting choices include a custom size. Print presets use pixel counts corresponding to 300 pixels per inch at the named dimensions. Confirm physical size, bleed and color requirements with the lab. The browser encoder does not set a custom print resolution or produce CMYK files.
- Each input is limited to 50 MiB and 64 megapixels. Each output is limited to 8,192 pixels per side and 16 megapixels. A ZIP can contain up to 240 MiB of encoded photos. Large images and archives require sufficient browser memory. Use smaller batches on mobile.
- Files are re-encoded. Original EXIF tags, animation and color profiles are not copied over. Quality scales and AVIF decoding depend on browser support. Keep originals for archival use.
- Folder and photo numbers keep repeated labels and filenames distinct. The ZIP uses one folder per size. The job name, if supplied, replaces the original filename stem.

## Local operation and tests

Serve the repository root over HTTP and open `/multi-size-photo-exporter/`. The standalone edition loads local resources and requests the [example](../focus-stacking/assets/butterfly.jpg) only when chosen. The tool processes photos in memory and sends no user images to a server. Only explicitly saved size settings persist in local storage. The website edition includes the site's shared scripts.

Run `node engine.test.cjs` to exercise frame geometry and archive naming. Run `node browser.cjs` with Chrome and playwright-core available for upload, pixel, format, ZIP and layout tests. Browser requests are intercepted locally. Optionally set MX_SITE to the absolute path of the website HTML to test both editions. Site scripts are stubbed in this suite. Tests read ZIPs with [JSZip](../exif-photo-border/vendor/jszip/jszip.min.js).

## Credits

The tool is [MIT licensed](LICENSE). It reuses [shared styles](../luminosity-masks/studio.css), [Manrope](../focus-stacking/assets/manrope-LICENSE.txt) and [fflate](../pdf-compressor/vendor/fflate.min.js) ([license](../pdf-compressor/vendor/fflate-LICENSE.txt)). The example and preview use [Orange butterfly on violet flowers](https://commons.wikimedia.org/wiki/File:Orange_butterfly_on_violet_flowers_(Unsplash).jpg) by Dominik Scythe, CC0.
