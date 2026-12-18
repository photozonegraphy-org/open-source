# Third-party notices

The MIT license covers PhotoZone code and the original generated graphics. The AI worker comes from PhotoZone Background Remover. Third-party files retain the following notices and terms.

## Fonts

The [catalog](fonts/catalog.json) contains 3,000 unmodified Latin WOFF font files selected from PhotoZone Certificate Maker’s [Fontsource](https://fontsource.org/) collection. Each entry lists a file ID, display name, category, package version and optionally a base family ID. The suffix after two hyphens denotes a weight and an optional i for italic. The base ID identifies the Fontsource package and its corresponding copyright and OFL notice in fonts/FAMILY-ID.txt.

## Browser libraries

- [opentype.js](vendor/opentype-LICENSE.txt), [tiny-inflate](vendor/tiny-inflate-LICENSE.txt) and [string.prototype.codepointat](vendor/string.prototype.codepointat-LICENSE.txt) for font parsing and glyph outlines.
- [node-qrcode](vendor/qrcode-LICENSE.txt), [dijkstra](vendor/dijkstra-LICENSE.md) and [jsQR](vendor/jsQR-LICENSE.txt) for generating and reading QR codes.
- [Papa Parse](vendor/papaparse-LICENSE) for CSV input, [PDFKit](vendor/pdfkit-LICENSE) for PDF output and [JSZip](vendor/jszip-LICENSE.md) for ZIP output.

## Models, runtime and interface font

- [U²-Net](https://github.com/xuebinqin/U-2-Net), Qin et al., Apache 2.0. Unmodified [U²-Netp ONNX weights distributed by rembg](https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx) in vendor/u2netp.onnx. See [license](vendor/u2net-LICENSE.txt) and [preprocessing reference](https://github.com/danielgatis/rembg/blob/main/rembg/sessions/u2netp.py).
- [MODNet](https://github.com/ZHKKKe/MODNet), Ke et al., Apache 2.0. [Quantized ONNX conversion by Xenova](https://huggingface.co/Xenova/modnet/blob/main/onnx/model_quantized.onnx) redistributed unchanged as vendor/modnet.onnx. See [license](vendor/modnet-LICENSE.txt).
- [ONNX Runtime Web 1.17.3](https://www.npmjs.com/package/onnxruntime-web/v/1.17.3), Microsoft, MIT. Includes ort.wasm.min.js and ort-wasm-simd.wasm. See [license](vendor/ort-LICENSE.txt) and [third-party notices](vendor/ort-ThirdPartyNotices.txt).
- [Manrope](https://github.com/googlefonts/manrope), Manrope Project Authors. Latin variable WOFF2 under the [SIL Open Font License 1.1](assets/manrope-LICENSE.txt).
