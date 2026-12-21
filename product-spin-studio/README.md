# 360° Product Spin Studio

[Website editor](https://photozonegraphy.com/tools/product-spin-studio) · [Standalone editor](https://opensource.photozonegraphy.com/product-spin-studio/)

Build an interactive product view from 2–72 photos taken around an object. The player moves between photographed angles. It does not generate unseen surfaces or a 3D mesh. English, Simplified Chinese and Spanish controls are included.

![Product spin editor showing a coffee tin and frame strip](preview.png)

## Capture and edit

1. Keep the camera, lighting, focus and exposure fixed. Rotate the product in equal steps, for example 24 photos at 15° or 36 at 10°. Avoid repeating the starting shot at the end. The degree display assumes evenly spaced views of a full turn. Choose Back and forth for partial turns.
2. Open or drop the sequence. Numeric filename sorting puts frame 2 before frame 10. Add frames appends a sorted batch. Drag thumbnails or use the move buttons. Start here rotates the sequence so the selected picture becomes the first.
3. Drag the viewer, use the arrow keys or play the loop. Under Align, inspect individual frames with center guides and the first-frame overlay. Adjust position, angle and scale. Center all products estimates offsets from the image perimeter and a trimmed foreground bounding box. It works best against a plain or transparent backdrop. Review shadows and asymmetrical objects. Manual correction may give better results.
4. Style sets the output aspect ratio, background, fit, zoom, brightness, contrast and text watermark across the sequence. Changing the crop after centering may require realignment. The thumbnails show the source images.
5. Export the sequence. Check that the transition from last to first is smooth. Guides and alignment overlays are excluded.

## Share a spin

- **HTML** contains the edited JPEG frames and a standalone player. Open in a browser that allows local JavaScript or host the file on your website. Autoplay respects reduced motion. Vertical page scrolling remains available on touch devices.
- **ZIP** contains sequentially numbered JPEGs in the edited order, one per view.
- **PNG** captures the selected frame.
- **MP4 and WebM** contain one silent cycle. Enable repeat in the video player. Compatible browser video encoders and HTTPS or localhost are required.
- **GIF** loops automatically and uses an approximate palette sampled from the sequence. The maximum is 640 px wide and 20 fps.

When hosting the exported HTML, replace the path below with the file URL. Storefront rules vary. Only open HTML from trusted sources.

```html
<iframe src="/media/product-spin.html" title="Rotate this product" width="640" height="700" loading="lazy" sandbox="allow-scripts" style="max-width:100%;border:0"></iframe>
```

## Privacy and limits

Images are processed in memory. The editor does not upload them or autosave a project. The website edition includes PhotoZone's standard site scripts. Sharing the HTML or ZIP shares all edited views. Reloading discards the session. Opening another batch, adding frames or loading the example clears undo history.

Use browser-decodable raster images such as JPEG, PNG and WebP up to 24 MiB and 48 MP each, 240 MiB total. Working images are downscaled to at most 1600 px on their long side and a batch budget of approximately 30 megapixels. Choosing a larger export cannot recover source detail. Transparent pixels are composited onto the selected canvas color. Dense sequences may require a longer loop or higher frame rate. The editor limits output sizes for memory use. Choose a smaller output if a device struggles.

## Hosting and tests

Serve the repository root over localhost or HTTPS. Keep the [shared styles](../luminosity-masks/studio.css), Manrope font, [ZIP library](../pdf-compressor/vendor/fflate.min.js), [encoder wrapper](../depth-motion-studio/src/export.js) and [encoder bundle](../depth-motion-studio/vendor/encoder.mjs) at their relative paths. Serve .mjs as JavaScript and allow cross-origin requests for modules and fonts when using separate origins.

Run `node engine.test.cjs` from this folder. Run `node browser.cjs` with playwright-core available and Chrome installed with video encoding and ImageDecoder support. Set CHROME_CHANNEL to select another installed Chromium channel. PO_SITE can point to a local website HTML file. PO_OUT can point to a screenshot folder. Tests intercept local files and stub the website shell. They do not publish to a storefront.

## Credits

[MIT license](LICENSE) for the original studio, viewer and procedurally illustrated coffee tin in [sample.js](sample.js). [Manrope](../focus-stacking/assets/manrope-LICENSE.txt) is under the SIL Open Font License. [fflate](../pdf-compressor/vendor/fflate-LICENSE.txt) is MIT licensed. See [shared notices](../depth-motion-studio/THIRD_PARTY_NOTICES.md) for Mediabunny (MPL 2.0), gifenc (MIT) and corresponding sources.
