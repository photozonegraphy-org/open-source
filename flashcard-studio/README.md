# Flashcard and Quiz Studio

- Website edition https://photozonegraphy.com/tools/flashcard-studio
- Standalone edition https://opensource.photozonegraphy.com/flashcard-studio/
- Source https://github.com/photozonegraphy-org/open-source/tree/main/flashcard-studio

Free open-source study tool for students. Make cards by hand, paste spreadsheet cells or import a UTF-8 CSV or TSV table. Questions and answers are required. Hints and topics are optional. Practice with flashcards, written answers or multiple-choice quizzes, then retry missed cards.

The interface supports up to 50 decks with 2,000 cards per deck, subject to browser storage limits. Filter by topic, new cards, due reviews or stars. Swap sides, shuffle or choose a session size. The starter decks cover Spanish vocabulary and algebra.

Flashcard ratings schedule reviews locally. Quizzes compare answers with the deck and do not change review dates. Written checks ignore case and extra whitespace. They do not evaluate synonyms or equivalent equations.

Cards and progress are stored in the current browser profile when storage is available. No account is required. Each edition has its own storage. Use Back up all to download plain JSON before changing devices. Restoring a backup replaces the current library.

## Running locally

Serve the open-source repository root as a static site and open /flashcard-studio/. The app has no build step. The standalone page uses the [shared stylesheet](../luminosity-masks/studio.css), [Manrope font](../focus-stacking/assets/manrope-LICENSE.txt) and [CSV Cleaner parser](../csv-cleaner/engine.js). Keep their paths intact. The main website loads static editor assets from the open-source domain and includes the normal website navigation and analytics. The editor does not send card content to a server.

## Study workflow

Choose a deck or select New deck. Edit cards to add a hint or topic. Star tricky cards for later. When the study area has focus, press S to star, Space to flip from the flip button, or 1–4 to rate recall or pick an answer. Switch modes or settings to start a fresh round. The current round in each deck is saved after completed questions. An answer awaiting Next question is asked again after a reload.

- Again marks a card as due immediately and puts it on the retry list.
- Hard schedules a review after 24 hours.
- Good doubles the previous interval with a minimum of three days.
- Easy triples the previous interval with a minimum of seven days.

Intervals cap at 365 days. Start a new Due and new round to include cards that have become due. Changing a question or answer resets its review interval. The multiple-choice mode prefers other answers in the same topic and switches to written practice when no alternative exists.

## File formats

Import UTF-8 tables up to 2 MB. Use Question, Answer, Hint and Topic in order. A header is optional. Fields are limited to 600, 1,600, 300 and 60 characters respectively. CSV exports protect formula-like cells with a leading apostrophe. JSON preserves exact content and scheduling. The editor accepts version 1 backups up to 32 MB. Keep backups private. If browser storage is unavailable or full, download the backup before leaving the page.

## Tests

Run `node engine.test.cjs` from this directory. Run `node browser.cjs` with playwright-core available and Chrome installed. The browser suite serves files through local route interception. Set FS_SITE to the absolute path to the website HTML to check that edition too.

Released under the [MIT license](LICENSE).
