# PhotoZone Calendar Event Maker

[Standalone edition](https://opensource.photozonegraphy.com/calendar-event-maker/) · [Website edition](https://photozonegraphy.com/tools/calendar-event-maker) · [MIT license](./LICENSE)

Create a calendar attachment for a portrait session, workshop, appointment or multi-day event. The editable example opens one week ahead. New event replaces the untouched example. After you edit it, Add event appends another entry.

![Calendar event editor and live time zone comparison](./preview.png)

## Workflow

1. Choose a preset or enter a title and location. Set dates and the time zone where the event happens.
2. Check the comparison clock. A different event zone keeps the clock fields and changes the instant. Changing the comparison zone only changes the preview.
3. Choose an optional reminder, availability, repeat count, link and notes. Selecting a day on the month grid moves the start and preserves the date span.
4. Review Agenda. Overlap warnings compare busy timed events in this schedule only. Selecting one occurrence opens its whole series for editing.
5. Save a JSON project to edit again or download one ICS calendar containing all dates. Import the calendar into a compatible app. Repeated imports may create duplicates. This tool has no email delivery, calendar sync or RSVP service.

## Dates and interoperability

The [calendar engine](./engine.js) generates [RFC 5545](https://www.rfc-editor.org/rfc/rfc5545.html) files. Timed entries are resolved independently with browser time zone data and written in UTC. A local clock gap blocks export. For a repeated time the earlier or later choice applies to both endpoints of that series. All-day dates are inclusive in the editor and exclusive at the end in the file. Display alarms are relative to event start and may be ignored by the importing app.

Repeats produce individual VEVENT records, each with a stable identifier derived from the project event ID and occurrence number. Daily, weekly, fortnightly and monthly patterns include the first date in the count. Months without the requested day are skipped. Dates must be in 1900–2199. Use up to 100 dates per series and 250 total.

## Import

Use the sample CSV or a saved project. File limit is 8 MiB. Imports replace the open schedule after validation and confirmation. Use a UTF-8, comma-separated file with a header. Quote fields containing commas or newlines.

```csv
title,date,start,end,endDate,zone,location,allDay,alarm,repeat,count
Studio,2027-05-01,10:00,11:30,,Asia/Dhaka,"Studio, room 2",false,30,weekly,3
Exhibit,2027-05-04,,,2027-05-06,Europe/London,Main hall,true,none,none,1
```

- Required fields are title and date. Timed events also require start and end in 24-hour HH:MM. Use YYYY-MM-DD dates. Blank endDate uses the start date. Set a later endDate for overnight bookings.
- Optional zone is an IANA name and defaults to the device zone. allDay accepts true or false. busy accepts busy or free. fold accepts ask, earlier or later.
- Optional repeat accepts none, daily, weekly, biweekly or monthly. Supply count for repeats. alarm accepts none or minutes before start (0, 5, 10, 15, 30, 60, 120, 1440, 2880 or 10080).
- Other supported columns are location, notes and url. Supply only a complete HTTP or HTTPS link. The tool does not fetch it.

## Running locally

Serve the repository root over localhost or HTTPS and open /calendar-event-maker/. Keep the [shared styles](../luminosity-masks/studio.css), [font](../focus-stacking/assets/manrope-latin-wght-normal.woff2), [Papa Parse 5.7.1](../business-card-maker/vendor/papaparse.min.js) and [its license](../business-card-maker/vendor/papaparse-LICENSE). No build step or remote provider is needed. The standalone editor loads static assets. The website edition includes shared navigation and analytics. The editor keeps your schedule in tab memory. Notes and links appear in exports and clipboard copies.

Run `node calendar-event-maker/test.cjs` with Node 22 or later. For an independent parse set CAL_ICAL to the absolute path of ical.js 2.2.1 dist/ical.js. Run `node calendar-event-maker/browser.cjs` with playwright-core and Chrome installed. CHROME_CHANNEL can select msedge and PO_SITE can point to the local website HTML. Tests intercept page requests and use generated fixtures.
