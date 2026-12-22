# PhotoZone Prompt Lab

[Standalone editor](https://opensource.photozonegraphy.com/prompt-lab/) · [Website edition](https://photozonegraphy.com/tools/prompt-lab) · [MIT license](LICENSE)

![Two prompt variants with response checks for a gallery delivery message](preview.png)

## Compare prompts

1. Choose a starter or a blank project. The gallery replies are written examples. Replace them for a real evaluation.
2. Write two prompts for the same task. Put variables like `{{client}}` in either prompt. The editor adds fields for each case. Add a case, duplicate inputs, or download a CSV template and fill it in.
3. In Checks, set the requirements shared by both prompts. An expectation can refer to a variable available only in the checks, such as `{{expected}}`. This keeps a reference answer out of the prompt unless you include it explicitly.
4. On the hosted editor, copy the two filled prompts into separate conversations with the same model and settings. Paste each response. Check the results, then repeat for other inputs. The editor runs in memory without a model or API key.
5. Results shows pass rates among scored replies, counts cases scored on both sides and separates A-only passes, B-only passes, shared successes and shared failures. Click a result to inspect the case. Use CSV for results and project JSON to resume later.

## Run on a local model

Use the [latest Local AI Server kit](../local-ai-server/README.md). Re-download it if your existing dashboard lacks the Prompt Lab link. Open the private dashboard, verify your model in **Model & test**, then choose **Compare prompts in Prompt Lab**. Import a saved project or create a new one. Review the templates and case data before sending anything. Run one case or all cases.

The dashboard uses its existing private session and POST /test endpoint for two independent requests per case, A then B. It keeps the selected server model, main prompt, filters, rate limit and context limits. It shows the model, elapsed request time and output tokens for local responses. Keep settings unchanged while comparing. A 429 response triggers a limited wait and retry. Stop cancels further work and the active request. Completed replies replace prior results. Unfinished prompts keep their old replies. Review the response sources before drawing conclusions, particularly after a partial run.

## Checks and file formats

- Required and excluded phrases use substring matches, one expression per line. Exact and prefix checks trim surrounding whitespace. Text checks normalize Unicode to NFC and ignore letter case unless enabled. JSON uses strict parsing and top-level field presence with case-sensitive keys. Word counts use whitespace. Missing replies, missing rule inputs and replies without checks receive no pass or fail.
- Rules test formatting and expected text. They do not prove accuracy, quality or safety. Review the original replies. Model responses may vary across repeated calls.
- UTF-8 comma-separated input supports quoted fields and multiline cells. Use up to 50 cases, 12 active variables and 50 input columns. Variable names start with a letter, followed by letters, digits or underscores, up to 40 characters. Use `case_name` for optional row labels. Additional CSV columns are kept in project data. The template export includes the active fields. CSV exports prefix possible spreadsheet formulas with an apostrophe.
- Changing a prompt invalidates its replies across the project. Changing a case value only clears responses for prompts using that input. Rule-only changes rescore existing replies. File import is limited to 8 MB. Full JSON projects include prompts, variables, responses and rules. Previously saved replies display as Saved on import.
- The website edition includes shared navigation and analytics. Copying a prompt to a third-party service shares that text with the service. The local dashboard loads the workspace from the computer. Avoid secrets in your inputs. Review exported data before sharing. The results CSV includes rule details and may include expected values.

## Development

[engine.js](engine.js) exports template substitution, scoring, CSV and validation functions for Node.js and the browser. [app.js](app.js) owns the editor. Serve the repository root to load shared [styles](../luminosity-masks/studio.css) and [fonts](../focus-stacking/assets/).

Run `node engine.test.cjs` and `node ../local-ai-server/pack.cjs` from this directory. Rebuild the server kit after editing the workspace markup, styles or JavaScript. The dashboard loads only the marked workspace fragment and a local client. The hosted pages never load the private client.

With playwright-core and Chrome installed run `node browser.cjs`. Set CHROME_CHANNEL to msedge for Edge. Set PO_SITE to the website HTML file to exercise both editions, and optionally PO_OUT to a screenshot directory. The browser test verifies the packaged workspace, starts an isolated gateway on ephemeral loopback ports and uses a simulated Ollama service. Real inference depends on the user's runtime and model.
