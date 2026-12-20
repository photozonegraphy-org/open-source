# World Clock and Meeting Planner

[Standalone planner](https://opensource.photozonegraphy.com/meeting-planner/) · [Website edition](https://photozonegraphy.com/tools/meeting-planner) · [MIT license](LICENSE)

Compare up to ten time zones and find meeting times that fit different working hours. The first clock follows the device time zone. Choose a reference location under **Plan in** to change the date and time controls while preserving the selected instant.

## Using the planner

- Search by city or time-zone identifier. Search covers the browser’s supported zone names and a selection of city and country aliases. It is not a complete geographic directory.
- Select a date, start time and duration between 5 and 480 minutes. The planner supports instants from 2020 through 2099 UTC. Drag the slider for minute precision or click the working-hours bars for five-minute steps. The blue band shows the portion of the meeting inside the reference day.
- Choose **Hours** on each row to set its workweek and hours. For an overnight shift, enable the day the shift begins. Equal start and end times mean all day on enabled days.
- **Find best times** samples starts on a quarter-hour grid for seven elapsed days. Fewer locations outside working hours ranks first, followed by fewer total minutes outside those hours and earlier start times. Results are spaced by at least one hour or the meeting length, whichever is greater. A conflict-free time can be missed between grid points. The planner does not read private calendars or public holidays.
- **Now** follows the device clock. Picking a time or searching for suggestions pauses live updates. A copied plan link opens at a fixed instant.

## Time conversion and sharing

Time calculations use integer UTC minutes and the browser’s [Intl.DateTimeFormat](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/DateTimeFormat) time-zone rules. Update the browser and operating system for recent changes. Skipped times are flagged and repeated times have an offset selector. Calendar exports use UTC start and end times, UTF-8 line folding and text escaping in a single [iCalendar](https://www.rfc-editor.org/rfc/rfc5545.html) event.

There is no scheduling backend or account requirement. The share link carries the selected instant, duration, zone IDs, working hours and weekday masks in its fragment. Anyone with the link can see those details. The title, location and notes are excluded from the link. Copied and downloaded summaries and calendar files contain the meeting details. No invites are sent. The website edition also includes the usual site scripts.

## Run and test

Serve the repository root and visit /meeting-planner/. Keep the [shared editor stylesheet](../luminosity-masks/studio.css) and [Manrope](../focus-stacking/assets/manrope-LICENSE.txt) font available.

Run `node engine.test.cjs` with a recent Node installation. With Chrome and Playwright Core available, run `node browser.cjs`. Set MP_SITE to an absolute path to the website HTML to run the workflow there with external site scripts stubbed. MP_OUT optionally selects an existing folder for a screenshot.
