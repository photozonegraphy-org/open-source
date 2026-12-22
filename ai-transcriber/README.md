# PhotoZone AI Transcriber

[Standalone transcriber](https://opensource.photozonegraphy.com/ai-transcriber/) · [Website edition](https://photozonegraphy.com/tools/ai-transcriber) · [MIT license](LICENSE)

![A recorded reminder with an audio waveform and editable timed transcript](preview.png)

## Using the tool

1. Drop a recording, choose **Open audio or video**, or record through the microphone with permission. For video, the tool extracts audio. No video frames are displayed. Preview the result and adjust playback speed. Save WAV keeps a 16 kHz mono PCM copy.
2. Choose **Tiny** for a smaller download or **Base** to try another model. Select a range in seconds or use the playhead and the start and end buttons. Press **Transcribe**. The first run downloads the chosen model and runtime. CPU inference can take longer than playback.
3. Check uncertain text against the recording. Select a segment's play button to replay it. Edit the two numeric fields for start and end times in seconds. To split, put the text cursor between words and seek inside that segment. Merge joins the next segment. Add here inserts a segment in an empty gap.
4. Use **Needs review** to find empty segments, repeated text, segments over 8 seconds or 90 characters, and reading speeds over 21 characters per second. These are heuristics. A clean review list does not mean an accurate transcript.
5. Transcribing a range again replaces entire overlapping segments after confirmation. Cancel or failure leaves the previous transcript in place. Undo can restore previous edits until the recording is replaced or cleared. Download your work before closing the tab.
6. Export the full transcript as TXT, timed TXT, JSON with millisecond times, SRT or WebVTT. Import SRT or WebVTT into [Subtitle Studio](../subtitle-studio/) to style captions or burn them into a video. To find keywords in TXT, use the Notes only mode in [Local AI Chat](../local-ai-chat/).

## Processing and limits

- English only. Speech recognition can mishear names and numbers, omit words, repeat speech and generate text in noise. Always verify important material. No speaker identification or translation.
- Maximum 20 minutes and 150 MiB per input. Playback and conversion depend on browser audio decoding, available memory and codecs. PCM WAV is a useful fallback. Recordings are downmixed to mono. Channels with opposing phase can cancel.
- Local processing uses 20 ms energy windows and a selectable silence threshold. A region needs at least 120 ms above the threshold. The engine trims extended quiet gaps and looks for quieter boundaries before splitting long passages. Each model request covers up to 25 seconds. Boost increases the level of quiet sections before inference. It cannot recover missing speech. A higher threshold can discard quiet words.
- Segment times come from Whisper and are approximate. The tool offsets timestamps to the source timeline and constrains them to their analysis region. The transcript supports up to 3,000 segments and 1,000 characters each, with a 400,000-character subtitle export limit.
- The page does not save a transcript history or send recordings to an inference API. Downloading assets contacts PhotoZone and Hugging Face, which may redirect to file hosts. The website version includes shared site services such as analytics. Click tracking uses a fixed workspace label. The standalone page omits these shared website services. Cache removal affects this tool's named model cache on the current origin. Unload releases the speech worker. Only record with consent.

## Dependencies and hosting

Serve the repository root on localhost or HTTPS. Keep the [shared stylesheet](../luminosity-masks/studio.css), [fonts](../focus-stacking/assets/), [subtitle engine](../subtitle-studio/engine.js) and [browser runtime](../certificate-maker/vendor/) available at their existing paths. Microphone recording requires a secure context and browser permission. The server must allow module and WASM loading, including CORS for the website edition. Allow blob workers and model downloads.

The original code is MIT licensed. The existing [Transformers.js](../certificate-maker/vendor/transformers-LICENSE.txt) and ONNX Runtime Web files retain their own licenses. This tool requests q8 models on demand from the two pinned repositories. Weights are not redistributed here. The shared browser runtime adds about 23 MB.

- [Whisper Tiny English](https://huggingface.co/onnx-community/whisper-tiny.en/tree/794207fec2761281fe63a23a94b7e9f53a4efbc1) uses about 44 MB.
- [Whisper Base English](https://huggingface.co/onnx-community/whisper-base.en/tree/51eefc0af78b103839eda9e7e4f4186acc6517fe) uses about 80 MB.

## Tests

Run from this directory with Node.js. Browser checks require playwright-core and a locally installed Chrome or Edge.

- `node engine.test.cjs` checks silence, range offsets, chunk continuity, normalization, split timing, WAV encoding, review flags and subtitle round trips.
- `node browser.cjs` tests the local interface, invalid input, playback, waveform navigation, editing, cancellation, offline errors and exports. It uses the [Reframe test encoder](../video-reframe/vendor/media.js) to create short test videos. Set PO_SITE to the website wrapper path for both editions. Set CHROME_CHANNEL to msedge for Edge.
- `node model.test.cjs` runs the actual models with a local file server. Set PO_OUT to a temporary directory. Provide whisper-tiny.en/ and whisper-base.en/ with config.json, generation_config.json, preprocessor_config.json, tokenizer.json, tokenizer_config.json, onnx/encoder_model_quantized.onnx and onnx/decoder_model_merged_quantized.onnx from the revisions above. Supply transcriber-speech.wav from the [whisper.cpp JFK test recording](https://github.com/ggml-org/whisper.cpp/blob/master/samples/jfk.wav) and transcriber-test.wav, a six-second PCM speech fixture saying “The meeting starts at nine in the morning. Please bring your camera and a notebook.” The test uses a simulated microphone and writes transcriber-preview.png. No physical microphone is needed.
