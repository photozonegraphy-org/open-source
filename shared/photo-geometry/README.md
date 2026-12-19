# PhotoZone photo geometry

[Photo Scan Splitter](../../photo-scan-splitter/) and [Perspective Studio](../../perspective-correction/) use the same rendering and interaction code. Each page supplies its own controls and sets the editor mode in markup. Serve the full repository over HTTPS or localhost. Cross-origin website deployments need CORS access to the sample photos and font. Scripts use a Blob worker, OffscreenCanvas, createImageBitmap and modern JavaScript.

## How the engine works

- The worker reads raster files in browser orientation. Frame coordinates refer to pixel boundaries with the origin at the top left. The detector samples a preview capped at 1,440 px and separates foreground pixels by their largest color channel difference from the background. It traces connected regions, computes convex hulls and fits either a minimum-area rectangle or a quadrilateral with line refinement. A print may be missed, split or merged. Uneven lighting, indistinct edges and overlapping prints require manual adjustment.
- Snap edges examines nearby gradients on the original image. Sample columns vote for straight lines near each side. Unsupported sides keep their original line, and excessive or nonconvex movements are rejected. Verify snaps where the subject contains other high-contrast edges.
- The renderer maps output pixel centers back to the selected plane using a projective transform. It samples premultiplied colors with bilinear interpolation. Export uses up to 4 × 4 samples per pixel on reductions. Tonal adjustments follow geometry, including optional channel levels estimated on a 100 × 100 sampling grid. Sharpening depends on output resolution. The browser uses 8-bit canvas color and does not reproduce an archival color management workflow.
- Only the current preview is needed. While a worker render is pending the interface queues the most recent settings. A stale render is discarded. Browser memory, particularly for large images and ZIPs, can limit usable sizes.

## Verification

Run from this directory with Node.js. The browser checks require playwright-core and an installed Chrome. Requests for production origins are intercepted locally. The tests use the checked-out repository and stub the site's Cloud and navigation services. To exercise the two website pages, set GEOMETRY_SITE to the local PhotoZone_Live/tools directory. Optional GEOMETRY_DATA specifies a screenshot directory.

```sh
node engine.test.cjs
node browser.cjs
node benchmark.cjs
```

For the photo benchmark, prepare packed 160 × 160 RGBA crops using [the crop utility](../../photo-culling/tests/crops.py) in a dedicated test directory containing JPEGs. Run `node benchmark.cjs /path/to/crops`. The photographs are not redistributed.

On 300 local BSDS crops, the benchmark placed four images on each simulated 400 × 330 sheet with light or dark backgrounds and rotations up to ten degrees. Detection placed a center within 12 px for 1,194 of 1,200 expected prints. All four corners fell within 3 px for 1,185. A separate test used 300 simulated angled images. The first candidate landed within 6 px at all four corners for 276. Results describe these controlled composites only. Physical scanners, phone photographs, lighting and print borders vary.

## Dependencies and examples

- Original code uses the [MIT license](LICENSE). Manrope uses the [SIL Open Font License](../../focus-stacking/assets/manrope-LICENSE.txt). ZIP downloads use the repository copy of [JSZip](../../film-negative-converter/vendor/jszip/LICENSE.markdown).
- [Moraine Lake by Gorgo and Earthrise by William Anders, NASA](../../THIRD_PARTY_NOTICES.md) are public domain. Both examples use the lake from the Saliency Map Generator. The scan also uses Earthrise from that directory.
- The scan includes [Dominik Scythe's butterfly photograph](https://commons.wikimedia.org/wiki/File:Orange_butterfly_on_violet_flowers_(Unsplash).jpg) from Focus Stacking Studio, CC0, and the positive panel of [Lozère's Negative Positive-Picture](https://commons.wikimedia.org/wiki/File:Negative_Positive-Picture.jpg) from Film Negative Lab, public domain.
- The two examples are assembled locally from these assets. The example screenshots use the same photographs.
