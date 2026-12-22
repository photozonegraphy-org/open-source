# PhotoZone Local AI Chat

[Open the standalone tool](https://opensource.photozonegraphy.com/local-ai-chat/) · [Website edition](https://photozonegraphy.com/tools/local-ai-chat) · [MIT license](LICENSE)

![Local AI Chat with model selection and a message composer](preview.png)

## Getting started

1. Open the site in a recent desktop browser. The calculator, unit conversions, calendar and keyword search work immediately.
2. For free-form conversation choose a model and press **Load model**. Sending a first draft before loading changes that button to **Load & send**. Check the transfer size before continuing. No sign-in or API key is needed.
3. Type a message and press Enter. Shift + Enter inserts a line break. Ask follow-ups, choose a writing or teaching style, or set a shorter reply. The assistant can make mistakes, especially on names, quotations, obscure facts and instructions with several constraints.
4. **Stop** terminates inference and releases the model. To chat again, load the model. **Unload model** keeps the visible conversation. **New chat** clears the conversation, pending message and notes after confirmation. **Save chat** downloads the visible text as a plain text file. Keep it private.

## Local answer tools

| Try asking | What runs |
|---|---|
| What is 15% of 240? | Percentage calculator |
| (30 + 10) / 2 | Arithmetic parser with parentheses, unary signs and operator precedence |
| Convert 5 miles to km | Length, volume, mass, time and temperature conversions |
| What time is it in Tokyo? | Browser time-zone rules and device clock |
| 14 days after 2028-02-20 | Calendar dates using ISO input |
| How many days between 2024-02-28 and 2024-03-01? | Calendar-day difference |

The arithmetic tools use JavaScript numbers, rounding output to 12 significant digits. Avoid precision-critical work. A limited set of English patterns routes to these tools or a warning about live data or professional advice. Other input goes to the model once loaded. Source labels identify which path ran. There is no live web search, verification service or guarantee that the model will decline unanswerable questions.

**Notes only** is an extractive keyword search. Paste text or open a UTF-8 TXT or Markdown file of up to 100,000 characters and 400,000 bytes. The tool normalizes case and Unicode, ignores common English function words and ranks individual lines matching at least 60% of retained query terms. It displays up to four excerpts with line numbers and match counts. A match is a text search result, not validation. Replacing notes does not erase earlier excerpts from the conversation. Use New chat to remove them. Notes-only turns are excluded from the model prompt.

## Model runtime and privacy

- [Qwen2.5 0.5B Instruct](https://huggingface.co/onnx-community/Qwen2.5-0.5B-Instruct/tree/22942cb7d7ba4cc81bb4673549ca4d4614469b5e) has a 512 MB q8 weight file. The first load totals approximately 542 MB.
- [Qwen2.5 1.5B Instruct](https://huggingface.co/onnx-community/Qwen2.5-1.5B-Instruct/tree/d54957e3af1be04546436e874a60fe386041b244) has a 1.58 GB q8 weight file. The first load totals approximately 1.61 GB.
- Downloads use the pinned Hugging Face revisions and may redirect to Hugging Face file hosts. Weights are fetched separately and are governed by the respective model licenses. No model weights are distributed in this folder.
- The [shared runtime](../certificate-maker/vendor/) uses [Transformers.js](../certificate-maker/vendor/transformers-LICENSE.txt) and ONNX Runtime Web. A single-threaded WebAssembly worker handles inference. Processing needs more memory than the transfer size. Free memory, browser limits, available cache space and processor speed affect performance. Start with Quick. If storage is limited, including in private windows, a subsequent load may repeat the download.
- Prompts, model replies and imported notes are processed locally. No remote text generation API is used. Servers delivering site assets and model files receive normal network metadata. The website edition includes the standard PhotoZone analytics and navigation scripts. A fixed transcript click label keeps message text out of the shared click-label mechanism. The standalone page does not load those website services.
- The tool uses an origin-specific Cache Storage entry for the model. **Remove cached models** removes this tool’s named cache on the current origin. It does not erase browser HTTP caches, files already downloaded by the user or another origin’s cache.
- Up to 150 turns per session. Input is limited to 4,800 characters. Up to six recent completed non-notes turns are included, dropping older pairs until the prompt fits 2,048 tokens. A message too large on its own is returned to the composer. The selected reply cap is 96, 256 or 512 tokens. The model receives no tools, executable actions or external browsing privileges. User and model text are rendered as text.

## Self-hosting and tests

Serve the repository root over HTTPS or localhost and open /local-ai-chat/. Preserve the relative paths to [shared CSS](../luminosity-masks/studio.css), [fonts](../focus-stacking/assets/) and [runtime assets](../certificate-maker/vendor/). Serve JavaScript modules and WebAssembly with the correct MIME types. The host must permit blob workers, WebAssembly, runtime imports and the Hugging Face model downloads.

From this folder, with Node.js and playwright-core available, run the following.

- `node engine.test.cjs` checks the local tools, calendar, source matching and conversation isolation.
- `node browser.cjs` checks the responsive UI, text imports, inert HTML, exports, consent and failure handling with network interception. Set PO_SITE to the absolute path of the website wrapper to test both editions, CHROME_CHANNEL to msedge for Edge and PO_OUT to a temporary directory to save chat.png.
- `node model.test.cjs` exercises actual inference. Set PO_OUT to a temporary directory containing Qwen2.5-0.5B-Instruct/ with config.json, generation_config.json, tokenizer.json, tokenizer_config.json and onnx/model_quantized.onnx from the pinned revision. Use LARGE=1 for the corresponding Qwen2.5-1.5B-Instruct/ files. The harness serves test files over loopback and redirects the worker’s model host there. It checks conversation context, supported local questions, a short writing task, input limits and cancellation. The test answers are examples, not a general accuracy score.
