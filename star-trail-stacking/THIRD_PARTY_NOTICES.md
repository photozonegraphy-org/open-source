# Model and asset notices

- Sky segmentation by xiongzhu666. [Original project and preprocessing](https://github.com/xiongzhu666/Sky-Segmentation-and-Post-processing) · [MIT license](vendor/skyseg-LICENSE.txt). Source weights from [JianyuanWang/skyseg](https://huggingface.co/JianyuanWang/skyseg). The ONNX model in vendor/skyseg-u8.onnx was converted locally using ONNX Runtime dynamic quantization with unsigned 8-bit weights. The model receives a 320 × 320 normalized RGB array and uses the first output. SHA-256 is `a0cd515e2895f3cb6b1f57efbade3415a3872efffc80ea5c7e55d4b80ecbc0c9`.
- AI loads the existing [Background Remover runtime](../bg-remover/THIRD_PARTY_NOTICES.md), ONNX Runtime Web 1.17.3 by Microsoft under the [MIT license](../bg-remover/vendor/ort-LICENSE.txt). See [third-party notices](../bg-remover/vendor/ort-ThirdPartyNotices.txt).
- Manrope Latin variable font under the [SIL Open Font License](assets/manrope-LICENSE.txt).
- The editor generates a simulated example locally. No online test sequences are distributed with this tool.
