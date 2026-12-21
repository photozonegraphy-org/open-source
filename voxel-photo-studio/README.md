# 3D Voxel Photo Studio

[Open the standalone studio](https://opensource.photozonegraphy.com/voxel-photo-studio/) · [Website edition](https://photozonegraphy.com/tools/voxel-photo-studio)

![Interactive preview of a village relief](preview.png)

Drop a PNG, JPEG or WebP image (24 MiB, 48 MP maximum). Drag to orbit, use arrow keys to turn by 5° or Shift with arrows for 1° steps. Use Spin for a turntable preview. Editor controls are available in English, Simplified Chinese and Spanish. The studio processes files in memory. Download work before switching images or leaving.

## Model

The longest side is 12–128 cells. Each occupied cell becomes a solid column of 1–48 blocks. Alpha cutoff and a near-white key control occupancy. Depth comes from the original image’s brightness, uniform thickness or a separate registered grayscale image. A map must match the source aspect ratio within 1.5%. White comes forward unless inverted. Depth curve remaps intensity before rounding. Saturation and median-cut color quantization affect color independently of depth.

This produces a stepped relief. The back is flat and the model cannot infer hidden geometry. Islands may be disconnected. The surface mesh is intended for rendering. It is not validated for printing.

- VOX version 150 stores solid blocks with Z up, the front facing negative Y, and a 1-based palette of up to 255 colors.
- GLB uses glTF 2.0 with Y up, front facing positive Z, 1 cm per block, face normals and linear RGB vertex colors. Internal faces are omitted and exposed column sides use merged quads. Materials require vertex color support.
- PNG renders the selected view with 1024, 2048 or 4096 pixels on its long edge. Transparent backgrounds are optional.
- GIF uses 36 views of a complete rotation on a square 480 px backdrop. Adjust zoom to allow space for the whole turn.

## Reuse and tests

Serve the open-source repository root over HTTP and open /voxel-photo-studio/. No build step. Keep the relative paths for [shared CSS](../luminosity-masks/studio.css), the Manrope font, the optional [lake](../depth-motion-studio/assets/lake.jpg) and [map](../depth-motion-studio/assets/lake-depth.png), and the on-demand [GIF encoder bundle](../depth-motion-studio/vendor/encoder.mjs). Serve modules as JavaScript and permit cross-origin requests when using separate origins. The website shell loads PhotoZone navigation and analytics separately.

Require [engine.js](engine.js) in Node or load it as a classic browser script. build(width, height, rgba, options, depthRGBA) expects row-major RGBA bytes and options with mode (light, flat or map), layers and colors. It returns null for an empty grid. vox(model) and glb(model) return byte arrays. faces(model, callback) emits a zero-based palette index, face normal index, origin and two three-component edges per quad.

Run **node engine.test.cjs** to check geometry and file encoding. Run **node browser.cjs** with playwright-core and installed Chrome. CHROME_CHANNEL selects an alternative channel with GIF ImageDecoder support. PO_SITE optionally points to the website HTML file, PO_OUT to a screenshot directory. Tests route requests to local assets and stub website shell scripts.

## Credits

[MIT license](LICENSE) for the studio including the original [village illustration](sample.js). [Manrope](../focus-stacking/assets/manrope-LICENSE.txt) uses the SIL Open Font License. See [shared notices](../depth-motion-studio/THIRD_PARTY_NOTICES.md) for Gorgo’s public domain Moraine Lake image, its computed depth map, gifenc (MIT) and the shared bundle containing Mediabunny (MPL 2.0).

Format references include the [MagicaVoxel specification](https://github.com/ephtracy/voxel-model/blob/master/MagicaVoxel-file-format-vox.txt) and [glTF 2.0](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html).
