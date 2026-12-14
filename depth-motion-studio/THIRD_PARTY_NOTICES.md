# Third-party materials

The editor's original code is MIT licensed. Other works retain their own terms.

- [Moraine Lake, Canada](https://commons.wikimedia.org/wiki/File:Moraine_Lake_17092005.jpg) by Gorgo, released into the public domain. The example depth map was computed locally from this image.
- Earthrise test fixture, Apollo 8, William Anders/NASA, December 1968. [Public domain in the US](https://commons.wikimedia.org/wiki/File:NASA-Apollo8-Dec24-Earthrise.jpg).
- [Manrope](https://github.com/googlefonts/manrope), SIL Open Font License, assets/manrope-LICENSE.txt.
- [Depth Anything V2 Small](https://github.com/DepthAnything/Depth-Anything-V2), Apache 2.0, [quantized ONNX Community conversion](https://huggingface.co/onnx-community/depth-anything-v2-small/blob/4472b7362082ad9968fee890ca0f1e5aca36b93d/onnx/model_quantized.onnx) stored unchanged as vendor/depth.onnx, 27,258,801 bytes. See vendor/Apache-2.0.txt and src/ai.js for SHA-256 checks. Input dimensions use multiples of 14 and normalized RGB, with the long edge capped at 770 px to bound memory use.
- [U²-Net Portable and MODNet](../bg-remover/THIRD_PARTY_NOTICES.md), Apache 2.0. Reused directly from bg-remover/vendor, 4.6 MB and 6.6 MB. [ONNX Runtime Web 1.22.0](../content-aware-fill/THIRD_PARTY_NOTICES.md), MIT, about 12 MB. These files load on explicit request only.
- [Mediabunny 1.66.7](https://registry.npmjs.org/mediabunny/-/mediabunny-1.66.7.tgz), Vanilagy and contributors, Mozilla Public License 2.0, vendor/mediabunny-LICENSE.txt. The link provides the corresponding source.
- [gifenc 1.0.3](https://registry.npmjs.org/gifenc/-/gifenc-1.0.3.tgz), Matt DesLauriers, MIT, vendor/gifenc-LICENSE.md.

To reproduce vendor/encoder.mjs, install mediabunny@1.66.7, gifenc@1.0.3 and esbuild@0.28.2 in a temporary directory. Bundle this entry point with esbuild --bundle --format=esm --minify --outfile=encoder.mjs.

```js
export {Output,BufferTarget,CanvasSource,Mp4OutputFormat,WebMOutputFormat,canEncodeVideo} from 'mediabunny';
export {GIFEncoder,quantize,applyPalette} from 'gifenc';
```
