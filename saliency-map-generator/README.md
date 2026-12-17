# Saliency Map Generator

[Open the standalone editor](https://opensource.photozonegraphy.com/saliency-map-generator/) · [PhotoZone Graphy edition](https://photozonegraphy.com/tools/saliency-map-generator)

Compare the parts of a photo that stand out through color, brightness or texture. For example, try the lake sample and compare the mountains with the water. Drag a box over each area and compare the mean scores. A small, bright detail can have a high peak but contribute little to the overall score.

## Run locally

Serve this directory with a static HTTP server and open index.html. No build step or model download is required. The standalone editor loads the scripts, stylesheet, Manrope and example images from this directory. Your input and analysis stay in the browser. The main website also loads site services and offers an explicit Save to Cloud action.

Open, drop or paste a JPEG, PNG, WebP or AVIF the browser can decode. Limits are 64 MB, 32 megapixels and 12,288 pixels per side. Large exports also depend on browser canvas limits and available memory.

## How to interpret the map

- Global compares smoothed colors to the overall image mean in approximate CIELAB.
- Local compares neighborhoods at three scales. It can reveal small differences in a busy area.
- Edge highlights fine detail. Grass or high-contrast lettering can outrank a face.
- Balanced combines 46% global, 34% local and 20% edge at the default detail weight.

The methods take inspiration from [frequency-tuned salient region detection](https://www.epfl.ch/labs/ivrl/research/saliency/frequency-tuned-salient-region-detection/) and [multi-scale center-surround analysis](https://cseweb.ucsd.edu/classes/fa09/cse258a/papers/itti-koch-1998.pdf). This implementation uses its own filters and normalization. Scores from 0 to 1 describe relative contrast within the current image and settings. They cannot establish gaze, meaning or viewer preference. A uniform image has no peak.

The editor computes scores on a bounded grid in a worker, with a main-thread fallback. A full-size overlay scales that grid to the input photo. Choose a finer grid to inspect small details. Drag to measure a region or choose a crop ratio and zoom. The crop search evaluates every placement at that grid size, maximizes the sum of scores inside the window and favors central placements on ties. Check faces and framing before saving.

## Exports and reuse

PNG exports include the visible comparison, heatmap, grayscale map, threshold mask, cutout or original crop. CSV contains one row per analysis row, left to right from the top. JSON includes settings, grid size, measurements and region coordinates. PNGs omit editor guides.

`src/core.js` exposes `compute(imageData, options)`, `summarize(scores, width, height, threshold, region)` and `crop(scores, width, height, ratio, zoom)` via CommonJS or window.PZSaliency. Regions use integer grid units with x, y, w and h. From the repository root run `node saliency-map-generator/tests/core.cjs`.

Original software is covered by the [repository license](../LICENSE). See [third-party notices](../THIRD_PARTY_NOTICES.md) for Manrope, NASA's Earthrise and Gorgo's Moraine Lake.
