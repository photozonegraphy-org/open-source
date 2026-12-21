# Long Exposure and ND Filter Calculator

- Website edition https://photozonegraphy.com/tools/nd-filter-calculator
- Standalone edition https://opensource.photozonegraphy.com/nd-filter-calculator/
- Source https://github.com/photozonegraphy-org/open-source/tree/main/nd-filter-calculator

Free tool for photographers to convert an unfiltered test shot into a long exposure. The first filter accepts stops, filter factor or optical density. Add a second filter in stops. Adjust aperture, ISO and brightness independently. Find the filter strength for a target time and compare shutter speeds across a range of filters.

The timer supports one second to 24 hours with an optional delay and sound. The photographer operates the camera manually. Background tabs and device sleep can delay alerts. Test on location.

Read shutter speed, aperture and ISO from supported EXIF data locally. Export a PNG field card, a CSV comparison table or a printout. The calculator requires no login. The illustrated water is a visual cue only.

## Using the calculator

Meter without the filters you want to add. Enter the test shutter as a fraction or in seconds. Read test photo accepts files up to 64 MB. Missing tags leave the corresponding inputs unchanged. Check the settings before starting a timer.

Quick buttons set the first filter. The comparison table replaces both filters and keeps the final aperture, ISO and brightness adjustment. Pin the current setup for a reference. A pinned setup is discarded when you leave the page.

## Exposure model

Multiply the test time by the square of the final-to-test aperture ratio, the test-to-final ISO ratio, and two raised to the sum of filter stops and desired EV change. Positive adjustment increases exposure. The multiplier for optical density D is 10 to the power D. The target solver uses the base-2 logarithm of target seconds divided by the unfiltered time at the final settings.

Ten nominal stops give a 1,024× multiplier. To model exactly 1,000× choose filter factor 1000 or optical density 3. See the [HOYA filter chart](https://hoyafilter.com/download/document/5b20d948a61c6.pdf#page=40) for typical labels. The calculator assumes constant light and does not model film reciprocity failure, actual filter tolerances or camera shutter rounding.

## Timer

The countdown takes a snapshot of the duration when you press Start timer. A low tone marks the start and a higher tone marks the end if sound is enabled and available. Clock updates use elapsed wall time, so late callbacks do not extend the calculation. Leave the page visible and the device awake. Changes to the system clock can affect the countdown. The tool cannot trigger a camera.

## Run locally

Serve the repository root as a static site and open /nd-filter-calculator/. Keep the [shared stylesheet](../luminosity-masks/studio.css), [Manrope font](../focus-stacking/assets/manrope-LICENSE.txt) and [ExifReader](../exif-photo-border/vendor/exif-reader.js) at their current paths. The website edition loads editor assets from the open-source domain and includes the usual navigation and site analytics. The calculator does not send photo contents to a server.

## Tests

Run `node engine.test.cjs` here. Run `node browser.cjs` with playwright-core and Chrome installed. Set ND_SITE to the absolute path of the website HTML for website checks. Browser requests are intercepted with local files.

[MIT license](LICENSE)
