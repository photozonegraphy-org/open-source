# Third-party materials

The project's MIT license covers original code. These materials retain their own licenses.

- [Earthrise](https://commons.wikimedia.org/wiki/File:NASA-Apollo8-Dec24-Earthrise.jpg), NASA, William Anders, Apollo 8, December 1968. Public domain in the United States. The practice pair is modified in the browser.
- Manrope variable Latin, SIL Open Font License, see assets/manrope-LICENSE.txt.
- [ExifReader 4.58.0 source](https://registry.npmjs.org/exifreader/-/exifreader-4.58.0.tgz), MPL 2.0, vendor/exifreader-LICENSE.txt.
- credentials.mjs bundles the Reader, Context and createC2pa exports of [@contentauth/c2pa-web](https://github.com/contentauth/c2pa-js) 0.17.3 as ESM with esbuild. Includes c2pa-utilities 0.5.3, c2pa-types 0.8.0 and c2pa-wasm 0.15.3. See vendor/c2pa-*-LICENSE.txt and vendor/c2pa.wasm.
- ONNX Runtime Web uses the sibling content-aware-fill/vendor runtime and its accompanying notices. About 12 MB shared on first use. Model sizes below are decimal MB. Model bytes are checked against pinned SHA-256 values in src/ai.js.

## Model weights

- [TensorFold Detectra v3](https://huggingface.co/TensorFold/detectra-v1/tree/2bbc31161daa46932e05ee6f96e7016ee817bbde), 43.7 MB, MIT, vendor/detectra-LICENSE.txt. Short edge 440, center 384, ImageNet normalization, sigmoid.
- [ONNX Community conversion of dima806 AI Image Detection](https://huggingface.co/onnx-community/ai-image-detection-ONNX/tree/e3cfe99f2841930a040a6281682c10c989965603), quantized ViT, 87.3 MB, Apache 2.0.
- [ONNX Community AI Source Detector](https://huggingface.co/onnx-community/ai-source-detector-ONNX/tree/9a1c4127b96f6b76e7674c01af2642bf248e5950), quantized ViT, 86.8 MB, Apache 2.0.

Both quantized models use 224 × 224 RGB, mean and standard deviation 0.5, softmax. See vendor/Apache-2.0.txt. Model names and training labels describe the underlying classifiers. No endorsement is implied.

## highgain 0.1.0

Copyright (c) Eli Mensch

Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
