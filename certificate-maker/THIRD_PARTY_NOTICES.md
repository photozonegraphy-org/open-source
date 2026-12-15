# Third-party notices

The MIT license in this directory applies to PhotoZone's original source, templates and geometric artwork. Third-party packages retain their licenses.

## Fonts

The [catalog](fonts/catalog.json) contains 13,470 faces from 1,470 source families. The base entry lists the Fontsource ID, family name, category and package version. Additional faces append a fifth field for the original family ID. The suffix after -- gives the weight, with i for italic. The 5,848 original static WOFF faces are unchanged Latin subsets. The 7,622 PZ Print faces are renamed static weight instances made from Latin WOFF2 files from @fontsource-variable using HarfBuzz and FontTools. A sixth field identifies the original variable package ID. The fourth field gives the package version. These instances retain the SIL Open Font License and family copyright notices. Each face shares its family license and copyright notice in fonts/FAMILY-ID.txt. Use the package ID and version to locate the source distribution from [Fontsource](https://fontsource.org/). Manrope for the interface is supplied under [its own notice](assets/manrope-LICENSE.txt).

See the [SIL Open Font License FAQ](https://openfontlicense.org/ofl-faq/) on embedding and distributing fonts. Rights in user-uploaded logos, images, text and signatures remain the responsibility of the issuer. No external certificate templates or stock seals are included.

## Browser libraries and models

- [opentype.js 1.3.4](https://www.npmjs.com/package/opentype.js/v/1.3.4), MIT, unmodified browser distribution. See vendor/opentype-LICENSE.txt, vendor/string.prototype.codepointat-LICENSE.txt and vendor/tiny-inflate-LICENSE.txt.
- [all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) under Apache 2.0. The [Xenova ONNX conversion](https://huggingface.co/Xenova/all-MiniLM-L6-v2/tree/751bff37182d3f1213fa05d7196b954e230abad9) supplies vendor/minilm.onnx (90,387,606 bytes) and vendor/vocab.txt (231,508 bytes), unchanged. See vendor/Apache-2.0.txt. src/ai.js checks their SHA-256 values. The editor uses a compact English WordPiece tokenizer, mean pooling and normalized cosine similarity.
- [U²-Net Portable and MODNet](../bg-remover/THIRD_PARTY_NOTICES.md), Apache 2.0, loaded on request from bg-remover/vendor. src/mask.js adapts the PhotoZone background removal worker for this editor. [ONNX Runtime Web 1.22.0](../content-aware-fill/THIRD_PARTY_NOTICES.md), MIT, reused from content-aware-fill/vendor.
- [QR tools](../qr-generator/THIRD_PARTY_NOTICES.md) supply node-qrcode, JSZip and jsQR for on-page scan checks and tests. See qr-generator/vendor for license files.
- [CSV and PDF tools](../csv-to-pdf/THIRD_PARTY_NOTICES.md) supply Papa Parse and PDFKit 0.21.0. See csv-to-pdf/vendor for their license files.

Optional BAAI BGE English v1.5 models (MIT) use the Xenova ONNX conversions for [Base Q8](https://huggingface.co/Xenova/bge-base-en-v1.5), [Small FP32](https://huggingface.co/Xenova/bge-small-en-v1.5) and [Large Q8](https://huggingface.co/Xenova/bge-large-en-v1.5). The worker downloads pinned weights directly on request, checks SHA-256 and normalizes CLS embeddings. No BGE weights are included in this repository.

## Optional text generation

- [Transformers.js 3.7.2](https://www.npmjs.com/package/@huggingface/transformers/v/3.7.2) supplies the unmodified browser bundle in vendor/transformers.min.js (Apache 2.0, transformers-LICENSE.txt), including Jinja (MIT, jinja-LICENSE.txt) and ONNX Runtime Web 1.22.0-dev.20250409-89f8206ba4 (MIT). The two ort-wasm-simd-threaded.jsep files come from the same distribution. See [ONNX Runtime license](../content-aware-fill/vendor/ort-LICENSE.txt) and [third-party notices](../content-aware-fill/vendor/ort-ThirdPartyNotices.txt).
- The [Qwen2.5-0.5B-Instruct ONNX model](https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct/tree/22942cb7d7ba4cc81bb4673549ca4d4614469b5e) is fetched on request from Hugging Face. The repository does not distribute its weights.

## Design import and local speech

- PDF.js browser and worker modules are copied from the [CSV to PDF distribution](../csv-to-pdf/vendor/pdfjs/) under Apache 2.0. See vendor/pdfjs-LICENSE.txt.
- Optional English recognition uses Transformers.js and the [Whisper Tiny](https://huggingface.co/onnx-community/whisper-tiny.en/tree/794207fec2761281fe63a23a94b7e9f53a4efbc1) or [Whisper Base](https://huggingface.co/onnx-community/whisper-base.en/tree/51eefc0af78b103839eda9e7e4f4186acc6517fe) ONNX conversions. The models are downloaded from Hugging Face on request. They are not redistributed in this folder.

## Social and PhotoZone marks

The social icon paths in src/symbols.js were converted from [Tabler Icons](https://github.com/tabler/tabler-icons) version 3.59.0. The original [MIT notice](assets/tabler-LICENSE.txt) is included. The PhotoZone Graphy wordmark comes from the [site logo](https://img.photozonegraphy.com/assets/photozonegraphy-logo.svg) and is used in both wide and square presentations. The names and marks belong to their respective owners. An artwork license does not grant a trademark license or imply endorsement. Use marks only where authorized.

## Science symbols

The prepared glyph outlines in src/science.js use the bundled Libertinus Math font. Its [SIL Open Font License](fonts/libertinus-math.txt) accompanies this project. Symbol names use the Unicode database supplied by Python, including [Mathematical Operators](https://www.unicode.org/charts/PDF/U2200.pdf). The [Commission on Isotopic Abundances and Atomic Weights](https://ciaaw.org/atomic-weights.htm) lists chemical element names, symbols and numbers. The line drawings and border treatments are generated in bin/science.cjs and src/art.js.
