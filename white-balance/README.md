# White Balance Studio

[Website](https://photozonegraphy.com/tools/white-balance) · [Standalone editor](https://opensource.photozonegraphy.com/white-balance/) · [Source code](https://github.com/photozonegraphy-org/open-source/tree/main/white-balance)

Correct a color cast in a photo and apply the same settings to a group of frames taken under consistent lighting. The example introduces a warm cast to the photograph before estimating a correction. Photos you open start with unchanged settings.

![White balance comparison at Grand Central Terminal](preview.png)

## Shooting with a gray card

1. Photograph a neutral gray card under the same light as the subject. Avoid glare, deep shadows and overexposed areas. Select the reference and up to 19 more photos together. Opening a new selection replaces the batch.
2. Choose the reference frame, enable **Pick neutral** and select the card in the preview. The picker reads the original at full resolution on either side of the comparison. Keyboard users can focus the image, move the target with the arrow keys and press Enter or Space. Shift moves ten pixels.
3. Choose a sample from 1 × 1 to 61 × 61 pixels. Use larger samples to average noise. Combine up to five references in the same lighting. Remove individual samples using their RGB buttons. Changes affect the whole batch. Remove the gray card frame from the list before exporting if you only want the other photos.
4. Drag the comparison divider to inspect corrections. Adjust the correction strength, warmth, tint, exposure, saturation and highlight roll-off. Picking a new reference or using automatic balance resets the strength, warmth and tint, while retaining tone settings. The three looks change warmth, tint and saturation.
5. Download the current corrected frame or save all frames in a numbered ZIP. The current view, clipping overlay and sample markers are excluded from the files. ZIP names include an index so duplicate camera filenames stay separate.

## Method and limits

- The browser decodes photos to 8-bit sRGB canvas data. RGB values are converted to linear light using the [W3C sRGB transfer curve](https://www.w3.org/TR/css-color-4/#predefined-sRGB). Channel gains bring the average reference RGB to its original luminance. Combining references uses the geometric mean of their gains. Strength interpolates the gains in log space.
- Auto balance uses the current preview and the [saturation-filtered gray-world approach](https://docs.opencv.org/4.x/d7/d71/classcv_1_1xphoto_1_1GrayworldWB.html). It excludes high saturation, very dark, near-clipped and translucent pixels. A predominantly colored scene can bias the result. Global adjustments cannot correct different light sources independently. Warmth and tint are relative controls for rendered photos, not camera Kelvin values.
- The histogram and clipping counts describe the corrected preview, up to 1,280 px on the long edge. Red marks any output channel at 255. Blue marks RGB black. Highlight roll-off compresses bright values and cannot reconstruct clipped source detail. Previews can differ slightly from full-size exports due to resampling, display profiles and encoding.
- JPEG, PNG, WebP and browser-supported AVIF inputs. Animated files decode to a still image. Use a RAW developer for camera files first. Maximum 40 MB, 40 MP and 16,384 pixels per side per image, 20 photos and 300 MB of inputs. The ZIP limit is 300 MB of encoded images. Browser memory limits can be lower.
- JPEG uses a white matte. PNG and WebP retain transparency. New files omit source EXIF. Work is held in memory until replaced, cleared or reloaded. Local photo processing does not require uploading files.

## Development

Serve the repository root on localhost or HTTPS and open `/white-balance/`. Keep the relative paths to the [editor stylesheet](../luminosity-masks/studio.css), [Manrope font](../focus-stacking/assets/manrope-LICENSE.txt), [JSZip](../exif-photo-border/vendor/jszip/jszip.min.js) ([license](../exif-photo-border/vendor/jszip/LICENSE.markdown)) and [sample photo](../lens-correction/assets/station.jpg). The sample is loaded on startup. The website edition includes PhotoZone navigation, consent, analytics and footer scripts.

- `engine.js` provides color conversion, gain estimation, tone adjustment, histogram and sizing functions. `app.js` implements the editor, batch management and downloads.
- Run `node engine.test.cjs` for reference colors, identity, histogram, alpha, bounds and tone tests.
- With Chrome and playwright-core installed, run `node browser.cjs` for local browser tests. Set WB_SITE to the absolute path of the website HTML to include that edition. Tests intercept requests and use local samples from the repository.

[Grand Central Terminal interior](https://commons.wikimedia.org/wiki/File:Grand_Central_Terminal_interior_-_DSC06459.JPG) by Daderot, [CC0](https://creativecommons.org/publicdomain/zero/1.0/). This tool's code is [MIT licensed](LICENSE). Third-party assets retain their own terms.
