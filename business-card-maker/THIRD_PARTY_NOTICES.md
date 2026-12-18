# Third-party notices

The MIT license covers PhotoZone code and the original generated graphics. The AI worker comes from PhotoZone Background Remover. Third-party files retain the following notices and terms.

## Fonts

The [catalog](fonts/catalog.json) contains 4,000 unmodified Latin WOFF font files selected from PhotoZone Certificate Maker’s [Fontsource](https://fontsource.org/) collection. Each entry lists a file ID, display name, category, package version and optionally a base family ID. The suffix after two hyphens denotes a weight and an optional i for italic. The base ID identifies the Fontsource package and its corresponding copyright and OFL notice in fonts/FAMILY-ID.txt.

## Browser libraries

- [opentype.js](vendor/opentype-LICENSE.txt), [tiny-inflate](vendor/tiny-inflate-LICENSE.txt) and [string.prototype.codepointat](vendor/string.prototype.codepointat-LICENSE.txt) for font parsing and glyph outlines.
- [node-qrcode](vendor/qrcode-LICENSE.txt), [dijkstra](vendor/dijkstra-LICENSE.md) and [jsQR](vendor/jsQR-LICENSE.txt) for generating and reading QR codes.
- [Papa Parse](vendor/papaparse-LICENSE) for CSV input, [PDFKit](vendor/pdfkit-LICENSE) for PDF output and [JSZip](vendor/jszip-LICENSE.md) for ZIP output.

## Models, runtime and interface font

- [U²-Net](https://github.com/xuebinqin/U-2-Net), Qin et al., Apache 2.0. Unmodified [U²-Netp ONNX weights distributed by rembg](https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx) in vendor/u2netp.onnx. See [license](vendor/u2net-LICENSE.txt) and [preprocessing reference](https://github.com/danielgatis/rembg/blob/main/rembg/sessions/u2netp.py).
- [MODNet](https://github.com/ZHKKKe/MODNet), Ke et al., Apache 2.0. [Quantized ONNX conversion by Xenova](https://huggingface.co/Xenova/modnet/blob/main/onnx/model_quantized.onnx) redistributed unchanged as vendor/modnet.onnx. See [license](vendor/modnet-LICENSE.txt).
- [ONNX Runtime Web 1.17.3](https://www.npmjs.com/package/onnxruntime-web/v/1.17.3), Microsoft, MIT. Includes ort.wasm.min.js and ort-wasm-simd.wasm. See [license](vendor/ort-LICENSE.txt) and [third-party notices](vendor/ort-ThirdPartyNotices.txt).
- [Manrope](https://github.com/googlefonts/manrope), Manrope Project Authors. Latin variable WOFF2 under the [SIL Open Font License 1.1](assets/manrope-LICENSE.txt).

## Search model

- [all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) under Apache 2.0. The [Xenova ONNX conversion](https://huggingface.co/Xenova/all-MiniLM-L6-v2/tree/751bff37182d3f1213fa05d7196b954e230abad9) supplies ../certificate-maker/vendor/minilm.onnx (90,387,606 bytes) and ../certificate-maker/vendor/vocab.txt (231,508 bytes), unchanged. See ../certificate-maker/vendor/Apache-2.0.txt. src/search.js checks their SHA-256 values. The editor uses a compact English WordPiece tokenizer, mean pooling and normalized cosine similarity.

The optional search worker reuses these files and adapts PhotoZone Certificate Maker’s MIT-licensed MiniLM code.

## Template portraits

PhotoZone supplied `Istiak_Ahmed_Mozumder.webp` (Istiak Ahmed Mozumder) and `shifaty-tasmim-riya.webp` (Shifaty Tasmim Riya) as named examples. No separate reuse license is stated here for these portraits. Use your own photos for distribution. Sample roles are illustrative.

## Legacy images unused by the current editor and gallery

The following Wikimedia Commons file pages identify the images as [CC0](https://creativecommons.org/publicdomain/zero/1.0/). The bundled JPEGs are resized for browser use. Names and businesses are sample data. The people shown do not endorse PhotoZone or its users.

- `assets/photos/0.jpg` — [Smiling woman with a phone (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Smiling_woman_with_a_phone_%28Unsplash%29.jpg)
- `assets/photos/1.jpg` — [Karl Fredrickson 2015-09-08 (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Karl_Fredrickson_2015-09-08_%28Unsplash%29.jpg)
- `assets/photos/2.jpg` — [Adult-asian-business-businessman-businesswoman-caucasian-1629589.jpg](https://commons.wikimedia.org/wiki/File:Adult-asian-business-businessman-businesswoman-caucasian-1629589.jpg)
- `assets/photos/3.jpg` — [Fashion-woman-model-portrait (24300464886).jpg](https://commons.wikimedia.org/wiki/File:Fashion-woman-model-portrait_%2824300464886%29.jpg)
- `assets/photos/4.jpg` — [Women Portrait Creative Commons.jpg](https://commons.wikimedia.org/wiki/File:Women_Portrait_Creative_Commons.jpg)
- `assets/photos/5.jpg` — [Photography-wallpaper-facial-hair-man-beard-chin-moustache-human-elder-portrait-1453095.jpg](https://commons.wikimedia.org/wiki/File:Photography-wallpaper-facial-hair-man-beard-chin-moustache-human-elder-portrait-1453095.jpg)
- `assets/photos/6.jpg` — [Photographer-camera.jpg](https://commons.wikimedia.org/wiki/File:Photographer-camera.jpg)
- `assets/photos/7.jpg` — [Business Professional (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Business_Professional_%28Unsplash%29.jpg)
- `assets/photos/8.jpg` — [Businessman-fashion-man-person (24217920542).jpg](https://commons.wikimedia.org/wiki/File:Businessman-fashion-man-person_%2824217920542%29.jpg)
- `assets/photos/9.jpg` — [Photographer's Equipment (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Photographer%27s_Equipment_%28Unsplash%29.jpg)
- `assets/photos/10.jpg` — [Smiling businesspeople (Unsplash).jpg](https://commons.wikimedia.org/wiki/File:Smiling_businesspeople_%28Unsplash%29.jpg)
- `assets/photos/11.jpg` — [Portrait (CreativeCommons).jpg](https://commons.wikimedia.org/wiki/File:Portrait_%28CreativeCommons%29.jpg)
