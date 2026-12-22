# PhotoZone Time Tracker

[Standalone](https://opensource.photozonegraphy.com/time-tracker/) · [Website](https://photozonegraphy.com/tools/time-tracker) · [MIT license](LICENSE)

![Example week and timer](preview.png)

Start a timer or log a finished session to replace the sample. A log supports up to 5,000 completed entries and one timer. Select a currency before the first session. Track each task with an optional client, project and billable rate. Repeat prepares another session using the same details. Edit, delete, mark billed or reopen an entry. Undo reverses the last entry change within this tab.

## Reports

Use Monday–Sunday weeks or inclusive date filters. The chart shows up to seven dates. Expand the project totals to filter by a client and project. CSV covers all filtered entries regardless of pagination. Save backup records the whole completed log as JSON. Open backup replaces the log after validation.

For a draft, filter to a single named client with up to 100 unbilled sessions. Download the JSON and choose Open in [Invoice Maker](../invoice-maker/). Review seller details, numbering and terms. Mark billed separately after invoicing. Each session has quantity one and a rounded charge. No exchange rates, taxes or payments are applied here.

## Timing and arithmetic

The timer uses device timestamps, counting time while the tab is backgrounded or the computer sleeps. Paused intervals are excluded. Check entries after a device clock change. Timer sessions use whole elapsed seconds and the local start date. A manual shift uses wall times and subtracts whole break minutes. An earlier end time indicates the next day. Enter net duration directly for daylight saving changes. Overlapping sessions count separately. Durations are limited to 999 hours, 59 minutes and 59 seconds.

Rates use the precision of the chosen currency. The engine multiplies integer minor units by seconds and divides by 3,600 with ties rounded up per session. The same integer amounts flow into the draft.

## Local use

Serve the repository root as static files and open `/time-tracker/`. Keep the shared [Invoice engine](../invoice-maker/engine.js), [Papa Parse](../business-card-maker/vendor/papaparse.min.js) for CSV, [styles](../luminosity-masks/studio.css) and [Manrope font](../focus-stacking/assets/manrope-latin-wght-normal.woff2) at their relative paths. Shared assets retain their licenses. No build or server API is required.

The standalone page requests the static assets above and its own scripts and styles. The website also uses PhotoZone navigation and analytics. Time Tracker processes entries in the browser and does not upload the log. Optional localStorage retains completed entries and the active timer on that origin until disabled or cleared. Form edits and undo history are temporary. Avoid shared profiles. Use one tab for editing. If a saved log changes in another tab, save a backup before reloading. Clearing site data or losing browser storage can erase the saved log. Backups and CSV are plain files.

## Checks

Run `node test.cjs` from this folder for time, validation and currency tests. With Playwright Core available and Chrome installed, run `node browser.cjs` for the standalone flow and draft handoff. Set `CHROME_CHANNEL=msedge` for Edge and `PO_SITE` to the absolute website HTML path to exercise that edition too. The test routes static requests to local files and stubs the site shell.
