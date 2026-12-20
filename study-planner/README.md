# Exam Study Planner

- Website edition https://photozonegraphy.com/tools/study-planner
- Standalone edition https://opensource.photozonegraphy.com/study-planner/
- Source https://github.com/photozonegraphy-org/open-source/tree/main/study-planner

Free student revision timetable with up to 30 topics, 100 sessions per topic and a 366-day planning horizon. Set exam dates, priorities, study length, breaks, daily session limits and days off. Use Week or All days to review your schedule.

Earlier deadlines get first claim on available slots. Priority breaks ties. Students can spread sessions across available days or fill the earliest slots first. Completed work counts towards the topic goal. Skipping blocks the slot and reschedules unfinished work where possible. The planner reports any shortfall.

Calendar and CSV downloads contain the remaining scheduled study sessions. Calendar times use local wall time. Print the timetable or save a JSON plan with session history. Remembering the last valid plan in this browser is optional. No account required.

## How scheduling works

Each session has the same length, with a break between consecutive slots. The planner generates slots from the later of today and the selected start date. Daily limits run Monday through Sunday. A session must finish on its study day or at midnight. Session dates must precede their topic's exam date. Other topics may be scheduled on that day. Keep the date free if you have an all-day exam.

For each deadline in order, the engine reserves the remaining capacity before that date. Earlier deadlines take precedence when available time is insufficient. If two topics share a deadline and priority, their entry order breaks the tie. The spread setting compares scheduled work with each topic's share of available time. When a deadline has no spare slots, the remaining work for that deadline or earlier takes precedence.

## Progress and files

Done records a completed topic against a date and slot number. Skip reserves that slot without credit. Changes in hours alter the times shown for those slot numbers. History can reverse either action. Completed sessions remain credited even if that date becomes unavailable. When a plan reopens on another day the planner recalculates unfinished work from the new date. It does not guess what you did earlier today. Skip earlier slots manually or move your daily start time.

The ICS download uses local times without a fixed time zone. Import it into a calendar set to the intended zone. The file is a snapshot. Remove the previous import before using a new one to avoid duplicates. Reopen a saved plain JSON plan with Open plan or drop it onto the editor. Files are limited to 1 MB. Browser storage is specific to the current edition and profile. Anyone using that profile can read a remembered plan.

## Run locally

Serve the repository root as a static site and open /study-planner/. Keep the [shared stylesheet](../luminosity-masks/studio.css) and [Manrope font](../focus-stacking/assets/manrope-LICENSE.txt) at their existing paths. The website edition loads editor assets from the open-source domain and the usual site navigation and analytics. The planner does not send study entries to a server.

## Tests

Run `node engine.test.cjs` here. Run `node browser.cjs` with playwright-core and Chrome available. Set SP_SITE to the absolute path of the website HTML to include that edition. The browser tests intercept requests with local files.

[MIT license](LICENSE)
