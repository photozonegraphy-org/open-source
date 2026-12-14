# Seam Carving

[Standalone editor](https://opensource.photozonegraphy.com/seam-carving/) · [Website edition](https://photozonegraphy.com/tools/seam-carving)

Resize a single photograph with horizontal or vertical seams, manual or machine-assisted masks, color adjustments and local exports. The website adds navigation, analytics and optional Cloud uploads. The standalone editor uses static local assets and has no upload service or analytics.

## Run offline

Download the repository and start `node seam-carving/bin/serve.mjs` at its root. Open http://127.0.0.1:43820/. No runtime package install is needed. Keep the sibling `bg-remover` folder for automatic masks. Detection starts automatically on image load, including the example. The first run downloads both models and the runtime (about 22 MB). Missing models, cancellation or an empty mask switch to proportional fit. Paint a mask manually to enable seam carving again.

## Workflow

1. Open, drop or paste a JPEG, PNG, WebP, AVIF, GIF or BMP supported by your browser. Animated sources use a single decoded frame. The initial target reduces the width to 80%. Original restores the source dimensions.
2. Choose a target in pixels, percent or by aspect ratio. Link dimensions for proportional changes. For a photo with an important subject, try modifying just one dimension first. The seam percentage controls how much of the aspect change uses background seams. Zero keeps the full image proportional and fills the remaining edges.
3. In Mask, draw green protection or red attraction with the brush, rectangle or ellipse. The erase tool restores neutral pixels. Red encourages removal when shrinking and insertion when enlarging. It cannot reconstruct a missing background. The dashed box spans all green areas, including any gaps and an adjustable safety margin. Seams cannot enter it, even when red paint overlaps. The priority slider controls the red attraction outside the box. Eight prior mask states can be undone.
4. Automatic mode combines MODNet portrait matting and U²-Netp subject detection by taking the higher confidence at each pixel. Choose a single model for a second pass. A model can miss a subject or classify background as foreground. Check the green overlay. Applying the threshold again replaces manual corrections and can be undone. Download a mask PNG to reuse later. Imports use green or white for protection, red for attraction and black or transparent for neutral. Use the same aspect ratio.
5. Split compares conventional scaling on the left with the result on the right. Source shows the original. Energy visualizes the starting contrast without mask costs. Seams shows removed paths in red and inserted paths in cyan. Replay animates the computed path order. Overlapping paths show the last pass. Normal playback takes 3.6 seconds. Zoom is relative to preview pixels.
6. Effects are applied after geometry. Bypass changes the preview only. Analysis describes nontransparent pixels in the result preview, with luminance, RGB channels, a histogram CSV and eight frequent quantized RGB groups. Group colors are means, not individual sampled pixels. Download the palette as JSON or CSS variables.
7. Save as PNG, JPG or WebP when supported. JPEG flattens alpha onto the selected background. Other encoders can preserve transparency. The output is re-encoded without copying source EXIF. Downloaded masks and maps use working resolutions. Only the website's Save to Cloud requests a result upload.

## Algorithm and limitations

The solver uses dynamic programming over connected paths through a luminance and alpha gradient. Gradient mode minimizes local differences. Forward mode adds a penalty for joining the left and right neighbors and transition costs for diagonal steps. The outer-edge slider discourages removal at the boundaries. Horizontal passes transpose the image. The planner uses the requested aspect ratio relative to the source, so proportional resizing requires no seams. It reserves a hard protection rectangle around the selection, then removes background paths and can insert paths on the other axis. If the aspect ratio still cannot be reached within the safe limits, the remaining margins use softened edge colors. This preserves subject geometry within grid and output pixel rounding. It cannot protect details missed by both models outside the box. Enlargement finds distinct paths on a shrinking copy, then inserts interpolated coordinates in a single pass. Both axes use the selected order.

For responsiveness, the grid is capped at 280, 480, 720 or 960 pixels on its longer side. A Web Worker computes a displacement map on this grid. The preview and export share the map. The final worker applies bilinear coordinate interpolation and alpha-weighted sampling to original decoded pixels at the requested dimensions. This is an approximation of full-resolution seam carving. Fine lines, people, text and repeating structures can distort. Try a finer grid, smaller change, different order or lower seam amount. Final grain and fine detail can differ from the smaller preview.

Limits are 40 MB, 24 MP, 8–8192 input pixels per side and up to a 16:1 source ratio. Output dimensions are 50–150% of each original dimension, with an 8192-pixel side and 24 MP overall ceiling. Large decoded photos require substantial memory. A smaller source may be necessary on mobile devices.

### References

- [Avidan and Shamir, Seam Carving for Content-Aware Image Resizing, 2007](https://www.merl.com/publications/TR2007-087)
- [Rubinstein, Shamir and Avidan, Improved Seam Carving for Video Retargeting, 2008](https://doi.org/10.1145/1360612.1360615)
- [Forward energy and transition costs](https://avikdas.com/2019/07/29/improved-seam-carving-with-forward-energy.html)

## Verification

Run `node --test seam-carving/tests/engine.cjs`. For browser regression checks, start the local server on the default port and run `node seam-carving/tests/browser.cjs` with the optional development dependency playwright-core and Google Chrome available. The tests use generated in-memory pixels and a fresh browser profile.

Original code is MIT licensed. See [third-party notices](THIRD_PARTY_NOTICES.md).