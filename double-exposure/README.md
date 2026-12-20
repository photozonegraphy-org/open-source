# Double Exposure Studio

[Standalone editor](https://opensource.photozonegraphy.com/double-exposure/) · [Website edition](https://photozonegraphy.com/tools/double-exposure) · [MIT license](LICENSE)

Combine two photographs locally. The example portrait and ridge are original Canvas drawings generated at startup.

1. Use Open photos to choose a base or a pair. Pick Add overlay for a second file. Drop two files or paste images one at a time. A single image dropped on a thumbnail replaces that slot.
2. Start with Screen for a dark portrait on a light background or Multiply for paper textures. Adjust exposure, saturation, contrast and opacity. Swap reverses the layers and changes the output aspect ratio.
3. Drag to position the overlay or use arrow keys for pixel steps. Shift moves ten pixels. At 100% scale the overlay is cropped to fill the base, automatically compensating for rotation.
4. Choose an automatic mask. Shadows and highlights use base luminance with a smooth transition. Gradients use the chosen direction. Paint over the result with Hide or Reveal. Each stroke has its own opacity. Mask view shows visibility before global opacity and blend mode.
5. Download the result or a grayscale mask. Output uses the base dimensions capped at 16 MP and 8192 px per side. The preview is downsampled to 1400 px. The final render uses horizontal strips to limit temporary buffers.

## Compatibility and data

Input accepts JPEG, PNG, WebP and browser-supported AVIF up to 100 MB, 48 MP and 16,384 px per side. Use [Image Converter](https://photozonegraphy.com/tools/image-converter) for RAW and HEIC first. Large pictures may exceed the available memory of a phone. The base is flattened over white. Canvas output uses display RGB. The blend controls operate on decoded pixels.

The standalone editor needs no account, model downloads or upload service. The hosted website also loads its usual site scripts and has an optional Save to Cloud button for rendered images. Replacing photos clears undo history. No persistent draft is stored.

## Running and testing

Serve the repository root and open /double-exposure/. Keep the [image loader](../shared/photo-input.js), [shared editor styles](../luminosity-masks/studio.css) and [Manrope font](../focus-stacking/assets/manrope-LICENSE.txt) accessible at their original paths.

Run `node engine.test.cjs`. For browser tests install Playwright Core and Chrome, then run `node browser.cjs`. MO_SITE optionally points to the hosted edition HTML for a simulated Cloud handoff. MO_OUT can point to an existing output directory for a screenshot and optional local JPEG fixtures named eso-*.jpg.
