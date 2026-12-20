# Third-Party Notices

Original repository software is licensed under the MIT License unless otherwise specified. Third-party components remain subject to their own licenses.

## Business Card Studio

See [Business Card Studio notices](business-card-maker/THIRD_PARTY_NOTICES.md) for local fonts, model weights, ONNX Runtime, QR, CSV, ZIP, PDF and typography libraries.

## Saliency Map Generator

- Manrope is distributed under the [SIL Open Font License](./saliency-map-generator/assets/manrope-LICENSE.txt).
- The example photo and comparison preview use [Earthrise](https://commons.wikimedia.org/wiki/File:NASA-Apollo8-Dec24-Earthrise.jpg), William Anders, Apollo 8, NASA, public domain.
- The lake example uses [Moraine Lake](https://commons.wikimedia.org/wiki/File:Moraine_Lake_17092005.jpg), Gorgo, public domain.

## AeroZone GunnerShip

The district update includes [Bilawal Sidhu's fleet models](./aerozone-gunnership/assets/FLEET-LICENSE.txt) under MIT, CC BY 4.0 models and animations, CC0 field recordings, audio effects and Unity Labs effects sheets. [Credits, source links and modification notes](./aerozone-gunnership/CREDITS.md) apply to the individual assets.

The [game asset register](./aerozone-gunnership/CREDITS.md) lists Poly Pizza models under CC BY 3.0 and CC0, Zuujis aircraft and Poly Haven textures under CC0, and Barlow Condensed under the SIL Open Font License. Keep the register and bundled license files with redistributions.

Includes the browser modules from [Three.js r180](https://github.com/mrdoob/three.js/tree/r180), distributed under the [MIT license](./aerozone-gunnership/vendor/LICENSE).

## Motion FX Studio
The browser editor includes MediaPipe Tasks Vision 0.10.22-rc.20250304 from [Google AI Edge](https://github.com/google-ai-edge/mediapipe), distributed under the [Apache License 2.0](./motion-fx-studio/vendor/LICENSE). The runtime bundle is renamed from vision_bundle.cjs to vision_bundle.js for browser MIME handling. Google-hosted hand and selfie segmentation weights load separately on demand. See [the guide](./motion-fx-studio/README.md).

## PhotoZone AI
The Windows preview redistributes the CPU runtime from [whisper.cpp v1.9.2](https://github.com/ggml-org/whisper.cpp/releases/tag/v1.9.2) under its [MIT notice](./photozone-ai/licenses/whisper.cpp.txt). English [Whisper weights](https://github.com/openai/whisper) are separate optional downloads under the [Whisper MIT license](./photozone-ai/licenses/Whisper.txt). Model conversions and hashes are documented in the [tool directory](./photozone-ai/). Microsoft .NET Framework and Visual C++ runtimes are separate system prerequisites.

## Text Case Converter — 1.0.0
The tool uses native browser and JavaScript functionality and has no external runtime software dependencies.

## Development and distribution services
GitHub Actions, GitHub Pages, Node.js and optional CDN services are used for testing or distribution. Their respective terms and licenses apply. These services are not bundled runtime dependencies of the Text Case Converter.

## Future tools
For each bundled third-party component, record its name, version, upstream URL, copyright notice, license and required attribution. Include license texts where required. Do not assume the repository MIT License replaces third-party license obligations.

## HDR Exposure Fusion

The example exposures and the blended photograph in the preview use Kevin McCoy’s St. Louis series under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). See [image credits and sources](./hdr-exposure-fusion/assets/CREDITS.md). The optional RAW importer uses the existing [LibRaw distribution](./image-converter/vendor/raw/).

## Lens Correction Studio

The included JPEG and the demonstration in the preview use [Grand Central Terminal interior](https://commons.wikimedia.org/wiki/File:Grand_Central_Terminal_interior_-_DSC06459.JPG) by Daderot under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The demo applies simulated lens defects. See the [tool credits](./lens-correction/README.md#credits) for local dependencies.

## Sensor Dust Remover

The included JPEG and preview use [Delicate Arch](https://commons.wikimedia.org/wiki/File:Delicate_arch.jpg) by Philippe Lavoie, released by the author into the public domain. The demo simulates dust marks in the browser. See the [tool credits](./sensor-dust-remover/README.md#credits) for local dependencies.

## Photo Print Studio

The example and preview use the public domain photograph [Moraine Lake](https://commons.wikimedia.org/wiki/File:Moraine_Lake_17092005.jpg) by Gorgo from the Saliency Map Generator assets. See [credits](./photo-print-studio/README.md#credits) for pdf-lib, JSZip, LibRaw and Manrope.

## Time-Lapse Deflicker

The simulated sequence and preview use the public domain photograph [Moraine Lake](https://commons.wikimedia.org/wiki/File:Moraine_Lake_17092005.jpg) by Gorgo. See [credits](./timelapse-deflicker/README.md#credits) for the shared video encoder, fonts and ZIP dependency.
