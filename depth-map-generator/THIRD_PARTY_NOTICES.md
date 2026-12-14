# Third-party materials

PhotoZone's editor code is MIT licensed. The following assets and models retain their own terms. Model hashes are pinned and verified in src/ai.js.

- [Depth Anything V2 Small](https://github.com/DepthAnything/Depth-Anything-V2) under Apache 2.0. The [ONNX Community conversion](https://huggingface.co/onnx-community/depth-anything-v2-small/tree/4472b7362082ad9968fee890ca0f1e5aca36b93d/onnx) provides model.onnx (99,060,839 bytes, unmodified as vendor/full.onnx) and model_quantized.onnx (27,258,801 bytes, reused from depth-motion-studio/vendor/depth.onnx). See vendor/Apache-2.0.txt.
- [Depth Anything 3 Base](https://huggingface.co/depth-anything/DA3-BASE) under Apache 2.0. The [ONNX graph and weights](https://huggingface.co/onnx-community/depth-anything-v3-base/tree/c56b234c94b459a116d5dc782edf4f2db5889276/onnx) load only on request, 646,912 and 412,068,352 bytes respectively. A single image is passed as a one-frame batch. Depth is converted to relative inverse depth before normalization.
- [U²-Net Portable and MODNet](../bg-remover/THIRD_PARTY_NOTICES.md), Apache 2.0. Reused from bg-remover/vendor, 4.6 MB and 6.6 MB. [ONNX Runtime Web 1.22.0](../content-aware-fill/THIRD_PARTY_NOTICES.md), MIT, about 12 MB.
- [Moraine Lake, Canada](https://commons.wikimedia.org/wiki/File:Moraine_Lake_17092005.jpg), Gorgo, public domain. The example uses the original from depth-motion-studio/assets and a locally computed depth map. The Earthrise test image in the same directory is by William Anders/NASA, Apollo 8, December 1968.
- [Manrope](https://github.com/googlefonts/manrope), SIL Open Font License 1.1, assets/manrope-LICENSE.txt.
