# PhotoZone Local AI Server

A local, text-only API gateway for Ollama with a private dashboard. The free server kit contains readable Node.js source, launchers and client examples. Model weights, Node.js, Caddy and Ollama are distributed separately and have their own licenses.

## Start here

1. Install [Node.js LTS](https://nodejs.org/en/download) 22 or newer and [Ollama](https://ollama.com/download). Open Ollama with its usual local settings on 127.0.0.1 port 11434. Keep cloud features disabled for local-only operation and avoid modified or remote models. The gateway only requests its listed local model tags.
2. Extract all files from the kit into a new folder. Review the source before running it. Use your own standard user account. Do not run as administrator.
3. On Windows double-click **Start PhotoZone.cmd**. On macOS or Linux run `sh start.command` from the extracted folder. On any supported desktop, including the VS Code terminal, run `node gateway.cjs` from the folder containing the gateway. No npm install is needed. Add `--no-open` to print the private link without opening a browser.
4. The dashboard at 127.0.0.1 port 8788 requires the private launcher link. Keep this link and your terminal private. Use the latest link after a restart. A new session token is generated per launch. Keep the launcher running.
5. Select a model, choose **Use model**, then **Download model** if needed. Review [Qwen2.5](https://ollama.com/library/qwen2.5/tags) and [Qwen2.5 Coder](https://ollama.com/library/qwen2.5-coder/tags) license terms for the selected size. Download sizes and suggested free memory are approximate. Start small on a laptop. Use **Check memory** to read RAM and available CPU count locally. Longer contexts and parallel requests can substantially increase usage.
6. Send a test message. Under **API keys** choose a name and expiry. Copy the key once into a private secret store. Never paste it into a public webpage, project, URL, prompt or source repository. Avoid entering secrets into shell history.
7. Stop the gateway using Ctrl+C in the launcher. Closing a browser tab leaves it running. Ollama runs separately and manages its own models. Remove unused models through Ollama.

## Prompt Lab

Open **Compare prompts in Prompt Lab** from Model & test in the private dashboard. This page uses the active server model and settings. Set up two prompts and import a project or CSV, then run one case or all cases. Each pair uses two independent dashboard test requests and counts against the dashboard quota. When the limit is reached the client waits and retries for about a minute. The Stop control cancels an active batch. Pause API leaves dashboard tests available. Review the rule matches manually before choosing a prompt.

Use the [hosted editor](https://photozonegraphy.com/tools/prompt-lab) for manual scoring. The public editor never needs the dashboard link or an API key. Save a project file to transfer work between the two. The kit contains the shared editor sources. To build from the repository, keep the sibling prompt-lab folder available.

## Connect applications

Use the base URL `http://127.0.0.1:8787/v1` on this computer. Supply the key as an HTTP bearer token. Configure PZ_API_KEY privately in your IDE or shell environment, then run `node example.mjs "Explain a CSS grid"`. The included request.http works with the VS Code REST Client extension. The dashboard has additional client snippets for Python, JavaScript, PowerShell and Bash.

- GET /v1/models lists the selected model. Verify installation in the dashboard.
- POST /v1/chat/completions accepts an object like `{"model":"photozone","messages":[{"role":"user","content":"Hello"}]}`. Use the photozone alias or exact active tag. Optional fields are stream, temperature and one of max_tokens and max_completion_tokens. Set stream to true for server-sent events.
- This is a subset of the chat completions API. Send 1–31 alternating user and assistant messages starting and ending with a user. System instructions come from the dashboard. Tools, image inputs, arbitrary model names and browser-origin API requests are disabled. Use a backend you control with its own user authentication.
- 400 means unsupported fields or invalid limits. For 401 check key expiry and scope. For 403 review access or content restrictions. For 413 shorten the conversation. For 429 reduce load. For 502 or 503 check Ollama, the model installation and whether the API is paused.

## Control and privacy

The gateway keeps settings, the main prompt and key digests in .photozone-local-ai/settings.json under the current user’s home folder. Treat the directory as private. New kits use setup.json for initial defaults. Saved settings take priority on future launches. To reset, stop the gateway and move that settings file to a secure backup. This removes access for existing keys until the original file is restored.

Key limits include model listing requests. The dashboard checks input size, conservatively estimates context use and caps generation time and output. Client temperature overrides the default within the allowed range. Pausing stops API requests. Revoking a key interrupts its active requests. Pausing, usage counters and rate windows reset on restart. The dashboard test remains available during a pause.

Use a trusted, single-user machine. The gateway has no chat database or transcript log. The private dashboard shows test content in memory. Your client, Ollama, system and proxy can have their own logs. Session tokens, profile files and local processes must be protected. Local applications with access to Ollama can bypass the gateway. Do not put secrets in the prompt. The optional phrase screen can be bypassed and can misclassify ordinary text. Review model output before acting on it. No model has shell, filesystem or tool execution privileges through this gateway.

## Optional custom domain

Use local access first. The gateway binds both listeners to IPv4 loopback. For a domain you control, configure DNS and run [Caddy](https://caddyserver.com/docs/automatic-https) on the same computer. Direct public hosting requires a reachable address and appropriate inbound connectivity to Caddy, typically ports 80 and 443. Do not expose ports 8787, 8788 or 11434. Keep your system and proxy updated.

Select **Custom domain** in the private dashboard. Confirm the hostname and download the generated Caddyfile. Review it before running `caddy run --config Caddyfile` from its directory. If Caddy already runs, integrate the site into your existing configuration. The route proxies /v1/* only. Test valid HTTPS and rejection of unauthenticated requests before use. A domain-enabled key is required. Remote prompts cross the network over HTTPS.

The hostname must be enabled again after every gateway restart. Disabling it stops remote requests through the supplied configuration. Remove the proxy route and DNS separately. This is a personal gateway. Review resource limits, proxy protections, authentication, availability and network exposure before any wider deployment.

## Source and tests

The [repository](https://github.com/photozonegraphy-org/open-source/tree/main/local-ai-server) stores kit files under server/. Run the launcher from that directory if working from source. The [configurator](https://opensource.photozonegraphy.com/local-ai-server/) also uses the repository’s shared studio CSS, font and JSZip distribution. Its project website edition loads shared PhotoZone services including analytics. All dashboard assets are local.

From the project root run `node test.cjs` for API and policy tests using a local Ollama fixture. With playwright-core installed and CHROME_CHANNEL set to chrome or msedge the same command tests the dashboard. Run `node pack.cjs` to rebuild server.zip and kit.js, then `node browser.cjs` to verify the setup page and downloaded ZIP. PO_SITE optionally points to the website HTML file. The fixture does not validate actual model output, hardware performance, DNS or TLS.

References include [Ollama API](https://docs.ollama.com/api/chat), [model pulls](https://docs.ollama.com/api/pull), [OWASP prompt injection prevention](https://cheatsheetseries.owasp.org/cheatsheets/LLM_Prompt_Injection_Prevention_Cheat_Sheet.html) and [JSZip licensing](https://github.com/photozonegraphy-org/open-source/blob/main/exif-photo-border/vendor/jszip/LICENSE.markdown). Original server and configurator code is MIT licensed. See LICENSE.
