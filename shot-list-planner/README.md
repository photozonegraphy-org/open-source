# Photography Shot List Planner

[Website](https://photozonegraphy.com/tools/shot-list-planner) · [Standalone planner](https://opensource.photozonegraphy.com/shot-list-planner/) · [Technical summary](llms.txt)

![Timed portrait session with the shot editor](preview.png)

## Plan a session

Choose **New list**, paste one shot per line, or customize a portrait, wedding, product, real estate, event, food, family or landscape template. Start with the call time and add travel and breaks as separate entries. Each of up to 300 entries takes 1 to 720 whole minutes.

- Select a shot to change its duration, location, framing, lens, notes and priority. Up and Down move it one place in the full list. Duplicate creates an unchecked copy.
- Add a JPEG, PNG or WebP reference up to 20 MiB. Each file becomes a JPEG thumbnail with a maximum edge of 720 pixels. Select the thumbnail to enlarge it. The original file stays unchanged.
- Use **On-set mode** to see notes alongside each shot. Tap the row to check it off. Filter to unfinished must-haves or search for a location or lens. Reset checks keeps your plan.
- Save a JSON plan to keep progress, including reduced reference images. Reopen that file on another device. Save regularly, especially before switching apps on a phone. There is no automatic draft storage.
- CSV and print always include every entry. The CSV omits images. Use **Print / PDF** and your browser’s PDF destination for a copy with references. Share files only with the intended team.

The schedule uses elapsed minutes from a local start time. Day offsets mark midnight crossings. It does not adjust for clock changes. Remaining time sums unchecked durations and does not count down in real time.

## Development

Serve the repository root and open `/shot-list-planner/`. [engine.js](engine.js) implements templates, validation, timing, filtering and CSV. [app.js](app.js) handles the browser interface, file handling and print layout. The page uses [shared styling](../luminosity-masks/studio.css) and its local font. The planner does not send shoot data to a server. The main website includes the usual PhotoZone navigation and analytics scripts.

Run `node engine.test.cjs` to check the templates, validation and randomized schedules. Run `node browser.cjs` with Playwright Core and Chrome installed. Set `CHROME_CHANNEL=msedge` to run against Edge. Set `PO_SITE` to the local website HTML path for the second edition. The harness intercepts page requests and stubs website shell scripts. Optionally set `PO_OUT` to an existing directory for sample exports and a screenshot.

[MIT license](LICENSE)
