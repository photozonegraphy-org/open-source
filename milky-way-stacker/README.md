# PhotoZone Milky Way Stacker

[Open the standalone editor](https://opensource.photozonegraphy.com/milky-way-stacker/) · [Website edition](https://photozonegraphy.com/tools/milky-way-stacker)

Stack a burst of still night photos on this device. The built-in example is generated from a seeded star field with nine rotations, a static ridge, independent grain and a transient trail. The input and output are shown at the same zoom and tone settings.

## Use

1. Capture short consecutive exposures on a steady tripod with identical focus, dimensions and settings. Prefer five or more lights for outlier rejection. Add any matching calibration sets under Files first.
2. Open 2–60 lights. The middle exposure is the initial reference. Choose another if its stars are sharper. Keep a copy of your source files.
3. Review Stars and Sky. The first pass assumes a 72% sky boundary on imported images. Drag the horizon, paint corrections or request AI detection. Keep trees, lights and terrain out of the sky. Use 100% for sky-only frames. The AI boundary can miss dark features. Enable AI once to refresh detection when the reference, AI exposure or source files change. The AI edge offset, feather and brush controls work on the detected boundary. Switch AI off to return to the manual horizon.
4. The preview updates automatically after each edit. Use Reference for moving foregrounds and Average on tripod for a completely still landscape. Review the table for low pair counts or unusually large shifts. Uncheck questionable exposures to remove them from the stack. The CSV records the latest run.
5. In Develop, lift faint tones with the asinh control and reduce gradients slowly. View Coverage for partial overlap and Rejections for discarded samples. Inspect corners and horizons at 100% before saving.

## Live editing

The editor queues the latest settings and keeps the current view, pan, zoom and comparison divider in place. Tone adjustments reuse the current stack. Blend changes reuse star fits. The sky model runs only when enabled and its inputs change. Updating calibration files or working resolution rereads the selected lights and scales existing brush strokes to the new dimensions.

During continuous slider movement, the Preview label marks a sampled draft. Each draft pixel uses the same aligned samples and rejection rules as the corresponding working pixel. Sky gradients and display detail can differ at this scale. The full working image is recomputed when movement stops. Download and cloud export stay unavailable until the finished image matches the current settings.

## Processing

The engine is original JavaScript. The [Astroalign paper](https://arxiv.org/abs/1909.02946) describes matching star patterns to register astronomy images. This implementation detects compact local maxima, estimates flux-weighted centroids, votes on transforms from pairs of bright stars with similar separation, then verifies candidates against a spatial index. It fits a least-squares similarity transform, optionally allowing small affine distortion with at least 12 matched pairs. Each transform maps the reference grid into a source for bilinear sampling. No date, GPS or polar alignment is required.

The report measures RMS distances between the fitted points in working pixels. A small RMS can still be a poor sky fit when foreground lights dominate. Unmatched frames are excluded. Wide lenses with complex distortion, long intervals, cloud, star trails within individual exposures and blurred stars can cause failure. Change the reference, shorten the burst or correct the mask. No alignment mode can reconstruct stars missing from all frames.

The three stacking options are mean, channel median and a single robust clipping pass followed by a mean. The last uses 1.4826 times the median absolute deviation per channel with a noise floor from the reference sky and a user minimum. A rejected color channel excludes that exposure at the pixel. At least three valid samples are needed. If a majority would be removed, all samples are retained. Compare the [Siril stacking guide](https://siril.readthedocs.io/en/stable/preprocessing/stacking.html) for other rejection methods. Persistent aircraft lights or clouds may remain. Coverage counts valid samples before clipping. The reference fills uncovered edges.

Calibration uses averaged masters. Subtract the matching dark including bias, or bias alone. Correct flats for bias and divide by their per-channel average before applying the reciprocal response. Very dim flat pixels use unity gain. There is no exposure scaling or flat-dark support. See the [Astropy CCD calibration guide](https://www.astropy.org/ccd-reduction-and-photometry-guide/v/dev/notebooks/05-03-Calibrating-the-flats.html). This is a photographic workflow. Samples may already be demosaiced, tone-encoded or resized. For quantitative work calibrate raw sensor values in a dedicated linear workflow. Use matched linear inputs when possible.

Gradient removal fits a separate robust plane to the lower sky quantiles in each channel. See [Siril background extraction](https://siril.readthedocs.io/en/stable/processing/background.html) for the limitations of modeling a sky background. The Milky Way itself can bias the fit.

## Formats and limits

- Up to 60 lights and 24 files per calibration set. Match all source dimensions and the decoder family. Use JPEG, PNG, WebP or a supported LibRaw camera file up to 120 MB and 64 MP. Many CR2, CR3, DNG, NEF, ARW, RAF, RW2, ORF, PEF and SRW files can be attempted. Decoder support depends on the actual camera and compression. Corrupt files may produce partial output.
- Native non-interlaced 16-bit PNG and unsigned mono FITS primary images up to 80 MB and 12 MP. FITS uses big-endian signed BITPIX 16, BZERO 32768 and BSCALE 1, first row at the bottom, with no Bayer or BLANK values. See [NASA FITS primary arrays](https://fits.gsfc.nasa.gov/users_guide/users_guide/node25.html). Color profiles, orientation tags and transparency are not preserved in 16-bit data. Alpha is composited against black.
- Auto fits a working budget of 36 million light pixels, 8 MP per frame and a 6,000 px long edge. Original refuses larger jobs. Large inputs, repeated exports and AI may exhaust a mobile browser. Reduce resolution or use shorter batches. The reference and all preview modes use the same working resolution. Export RGB rendered to opaque PNG (8 or 16 bits per channel) or JPEG (quality 0.98). Original EXIF is omitted.
- Samples use unsigned 16-bit storage and floating-point operations. Additional export depth preserves intermediate levels and cannot restore clipped source detail.

## Run and reuse

Serve the open-source repository root over HTTPS or localhost, for example with `python -m http.server 8000`. Open `/milky-way-stacker/`. No package build or backend is required. The reusable `src/engine.js` provides detection, registration, calibration, blending, gradient and tone functions. Inputs are interleaved RGB Uint16Array, masks are Uint8Array with 255 for sky. The code runs inside a worker and uses a local copy of the PhotoZone astrophotography codec.

The standalone page loads its own scripts, stylesheet and Manrope font. No telemetry or file upload. AI detection explicitly fetches the shared [sky model](../star-trail-stacking/THIRD_PARTY_NOTICES.md) and [ONNX runtime](../bg-remover/THIRD_PARTY_NOTICES.md) from sibling paths, about 55 MB initially. RAW import requests the sibling [LibRaw WebAssembly decoder](../image-converter/THIRD_PARTY_NOTICES.md) on demand. Keep those sibling directories available for the optional features. The website edition loads PhotoZone navigation, analytics and account services. Only the explicit Cloud action passes the rendered export to the cloud integration.

## Verification

Run `node tests/engine.cjs` with modern Node (22 or later). It covers 328 parameterized cases plus explicit masking, calibration, rejection, flat-field, PNG and FITS checks. For local UI checks install playwright-core, provide Chrome or set CHROME_CHANNEL, then run `node tests/browser.cjs`. MW_SITE can point to the absolute path of the website HTML file. The test intercepts requests using local files and mocks the website shell and cloud service.

Optional image benchmarks use a scratch directory outside this project. Install Pillow. Run the following from this folder with the same path for each step.

```sh
python ../astrophotography-noise-reducer/tests/prepare.py /tmp/mw-data
python tests/prepare.py /tmp/mw-data
node tests/sequence.cjs /tmp/mw-data
```

The preparation scripts download the [ESA/Hubble](https://esahubble.org/images/) and [ESO](https://www.eso.org/public/images/) crops and the [84-image star trail sample](https://github.com/javierbyte/startrails/tree/main/public/sample). Set MW_TEST_DATA to the scratch directory to exercise the real burst and sky model in the browser test. Place a supported CR2 there as canon.cr2 for the optional decoder check. The decoder test opens two copies to test the input pipeline only. No external photos are included in this project.

In a local run, all 415 pair checks against five reference positions in the 84-frame sequence met the sequence-specific drift bounds with 0.659 px mean fit RMS. A 13-frame mean stack showed 5.29 times the small-aperture contrast of unaligned averaging at 86 reference detections in the selected sky strip. On 200 image crops translated five pixels right and three up, 186 estimates were within 0.12 px on each axis and 14 were declined. The crop test uses known translations of published photos. The night-sequence test checks consistent motion and has no independent astrometric ground truth. These results are specific to the test data.

## License

PhotoZone code is distributed under the [MIT license](LICENSE). Manrope is included with its [SIL Open Font License](assets/manrope-LICENSE.txt). The three optional dependencies retain their respective licenses linked above.
