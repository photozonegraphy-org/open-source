# Grade and Final Exam Calculator

- Website edition https://photozonegraphy.com/tools/grade-calculator
- Standalone edition https://opensource.photozonegraphy.com/grade-calculator/
- Source https://github.com/photozonegraphy-org/open-source/tree/main/grade-calculator

Free local student calculator. Enter a current average and final weight in Quick mode. In Weighted mode enter each item's share of the full course and leave the remainder for the exam. In Points mode total possible coursework marks plus available exam marks determine the denominator.

Blank scores are pending. A zero counts as graded. The current average uses only graded items. Forecasts assume the expected pending average and the selected exam score. The tool compares targets, calculates the minimum exam percentage and whole marks, and identifies unreachable targets. It assumes no curve, minimum passing exam score, grade replacement or special rounding policy.

Import or paste up to 100 CSV or TSV rows. Use Item, Earned, Possible for points, or add Weight as a fourth column for course percentages. Save a JSON plan for reuse or export a CSV of target grades. Browser storage is opt-in and per edition. No account required.

## How the math works

Each graded item contributes its score fraction times its course weight. A pending item uses the expected pending score fraction. Add the final exam fraction times the exam weight to get the forecast. The required exam fraction is the target minus the coursework contribution, divided by the exam weight. When the exam has zero weight, only coursework determines whether a target is met.

The engine computes thresholds as integer fractions with BigInt. It rounds the required percentage upward to two decimal places and separately rounds the required marks upward to a whole mark. For example, an 80% average and a 30% final require 58 out of 60 marks to earn 85%. The fraction 58/60 is exact even though the displayed required percentage is 96.67%.

Enter percentages as numbers without the percent sign. Scores and weights support two decimal places. Exam totals must be positive whole numbers. Earned marks may exceed possible marks for extra credit, up to ten times the possible marks. Weights must be positive and cannot total more than 100%. Imports accept UTF-8 files up to 1 MB. Downloaded plans are plain JSON. A remembered plan holds the last valid calculation for this browser profile.

## Run locally

Serve the repository root as a static site and open /grade-calculator/. Keep the [shared stylesheet](../luminosity-masks/studio.css), [Manrope font](../focus-stacking/assets/manrope-LICENSE.txt) and [CSV parser](../csv-cleaner/engine.js) at their existing paths. The standalone calculator has no build step. The website edition loads editor assets from the open-source domain and the usual site navigation and analytics. The calculator does not send grade entries to a server.

## Tests

Run `node engine.test.cjs` in this directory. Run `node browser.cjs` with playwright-core and Chrome available. Set GC_SITE to the absolute path of the website HTML to include that edition. The browser tests intercept requests with local files.

[MIT license](LICENSE)
