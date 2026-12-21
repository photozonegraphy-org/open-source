# Photo Delivery Checker

[Standalone tool](https://opensource.photozonegraphy.com/photo-delivery-checker/) · [Website](https://photozonegraphy.com/tools/photo-delivery-checker)

![Example delivery with two duplicate files and a renamed JPEG](preview.png)

Choose a folder, drop photos or try the included example. Set the delivery rules and inspect the flagged files. Changing a rule checks the measurements again and clears any prepared archive. Filters only change the displayed rows. A CSV records the whole batch including filenames, recognized tag flags and any copy exclusions.

## Delivery rules

- Check up to 500 still JPEG, PNG and WebP files. Each is limited to 50 MiB, 48 megapixels and 32,000 pixels per side. Browser memory limits may be lower. File size rules use decimal MB.
- Check basic structure and browser decoding. Some damage can still pass. A SHA-256 digest finds exact matches across filenames. Similar photos need visual review.
- Check for recognized GPS, author, copyright and serial tags. Review sensitive photos yourself. The checks cannot identify every private detail, including details in filenames or visible pixels.
- Print checks orient the long edges together. For a borderless print, the smaller of the two pixels-per-inch ratios limits resolution. Cropping over 1% of the original area triggers review. Check framing, sharpness and color separately.
- JPEG preparation uses the original, applies orientation, fills transparency with white and never enlarges. It omits original metadata including copyright and color profiles. Re-encoding is lossy. Quality decreases in five-point steps down to 60% when necessary. Use your original exports for color-critical work.
- By default all flagged duplicates are skipped. Optionally keep the first eligible identical file in import order. Copies that become identical after rendering still require review when duplicate checks are enabled. The ZIP includes only copies passing the second check, up to 240 MiB total. Check skipped files before sending.

## Local setup

Serve the repository root over HTTPS or localhost and open /photo-delivery-checker/. The checker processes files in browser memory without uploads or persistent project storage. Example photos load on request. The website edition includes PhotoZone site scripts.

Run `node engine.test.cjs` for the validation suite. With playwright-core and Chrome installed, run `node browser.cjs` for uploads, folder selection, drag and drop, orientation, tag removal, ZIP contents and layouts. Set PD_SITE to the absolute website HTML path to include that edition with external site scripts stubbed. Browser tests use the repository copies of JSZip and piexif.

## Credits

Project code uses the [MIT license](LICENSE). Keep the [shared styles](../luminosity-masks/studio.css), [Manrope font](../focus-stacking/assets/manrope-LICENSE.txt), [ExifReader](../exif-extractor/vendor/exif-reader.js) ([license](../exif-extractor/vendor/exifreader-LICENSE.txt)) and [fflate](../pdf-compressor/vendor/fflate.min.js) ([license](../pdf-compressor/vendor/fflate-LICENSE.txt)) in their existing locations.

Example and preview photos

- [Moraine Lake](https://commons.wikimedia.org/wiki/File:Moraine_Lake_17092005.jpg) by Gorgo, public domain.
- [Orange butterfly on violet flowers](https://commons.wikimedia.org/wiki/File:Orange_butterfly_on_violet_flowers_(Unsplash).jpg) by Dominik Scythe, CC0.
- [Delicate Arch](https://commons.wikimedia.org/wiki/File:Delicate_arch.jpg) by Philippe Lavoie, public domain.
- [Grand Central Terminal](https://commons.wikimedia.org/wiki/File:Grand_Central_Terminal_interior_-_DSC06459.JPG) by Daderot, CC0.
