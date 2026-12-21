# Gallery Wall Planner

[Standalone tool](https://opensource.photozonegraphy.com/gallery-wall-planner/) · [Website edition](https://photozonegraphy.com/tools/gallery-wall-planner)

Arrange up to 16 photos on a studio wall, a solid background or a photograph of your own room. Export a client mockup and a separate set of measurements.

![Example gallery above a wood cabinet](preview.png)

## Set up a wall

- For a studio or plain wall, enter the desired width and height under Wall. Switch between centimeters and inches at any time. The internal unit is centimeters.
- For your own room, photograph a flat wall as straight on as possible. Include a measured reference on that same surface. Choose Use wall photo. The initial dimensions are provisional.
- Enter the physical width or height of the **entire photographed area** on the wall plane. The other side follows the photo aspect ratio. If the displayed size is already correct, confirm it. Alternatively, enter the length of your reference, select Mark two points and tap both ends of that length. Calibration reapplies the current arrangement. Escape cancels.
- The reference must span at least 1.5% of the image width. Estimated dimensions must be between 30 and 3,000 cm per side. A single scale cannot correct perspective, angled walls or lens distortion. Verify dimensions on site before ordering.

## Arrange prints

Open, drop or paste photographs. The first import replaces the example. Later batches append to the current set and run the selected layout. The automatic layout compares candidate column counts, favoring rows that fit the wall. Row and Column make single strips. Grid supports a custom column count. Changing the layout, spacing, group height or print order repositions the set.

Select a thumbnail to edit an individual frame. Outer sizes include the rim and mat. The visible opening subtracts both widths on each side. Position fields are measured to the outside top-left corner. Change finish colors, orientation, mat widths and crop zoom. Copy size and finish to all to make a matching set. Changing the size of one frame keeps its center fixed.

- Drag frames to move. Hold Alt while dragging to bypass snapping. Arrow keys on the canvas move by 0.1 of the selected unit. Shift moves by a whole unit.
- Select Crop and drag the image inside its opening. Zoom in to make more room for adjustments. Switch back to Move to place the frame.
- Review any overlap or boundary warnings. Use the thumbnail strip to select a hidden frame and change its coordinates. Reapply layout to recover frames outside the wall.
- Undo and redo retain up to 40 edits. New image imports and replacements start a new history. Clear or reload removes the layout from this editor.

## Outputs

Save mockup produces a JPEG, PNG or WebP with a longest edge of 1,280, 2,400, 3,200 or 4,096 pixels. Selection outlines and dimensions are omitted. A mockup may show a clipped or overlapping arrangement. Use Export for the scale drawing and CSV once the scale is set and all frames fit without overlaps.

The SVG and CSV list outer sizes, top-left positions, centers, visible openings, rims and mats. Measurements start from the top left of the **wall view**. Use the same reference when measuring the physical wall. The table describes frame geometry. Locate hanging hardware separately. The SVG diagram is scaled for viewing, and printing it at 100% does not reproduce life-size dimensions.

## Dependencies and privacy

Serve the repository root via HTTP or HTTPS. Open `/gallery-wall-planner/` with [shared styles](../luminosity-masks/studio.css), the [image decoder](../shared/photo-input.js), font and sample photos at their relative paths. The [geometry engine](engine.js) also runs under Node. The [renderer](render.js) draws the studio scene and previews with Canvas 2D.

Use still JPEG, PNG or WebP files up to 40 MiB, 32 megapixels and 12,000 pixels per side. In-memory copies are limited to a 1,600 px long edge for prints and 3,200 px for the wall. The tool renders mockups, not print production files. Standalone network requests load static files and examples. The website edition also includes shared navigation and analytics. Optional Save to Cloud passes the rendered mockup to PhotoZone Cloud. Local exports need no account.

## Tests

Run `node engine.test.cjs` here for deterministic layout, crop, spacing and calibration checks. With Chrome and playwright-core installed, run `node browser.cjs`. Set CHROME_CHANNEL to msedge for Edge. Set PO_SITE to the website HTML file to test that edition locally with a simulated Cloud handler. Set PO_OUT to an existing temporary directory to save screenshots and sample exports.

## Credits

[MIT license](LICENSE) · [Manrope license](../focus-stacking/assets/manrope-LICENSE.txt)

- [Moraine Lake](https://commons.wikimedia.org/wiki/File:Moraine_Lake_17092005.jpg) by Gorgo, public domain. Local [photo](../saliency-map-generator/assets/lake.jpg).
- [Delicate Arch](https://commons.wikimedia.org/wiki/File:Delicate_arch.jpg) by Philippe Lavoie, public domain. Local [photo](../sensor-dust-remover/assets/arch.jpg).
- [Grand Central Terminal](https://commons.wikimedia.org/wiki/File:Grand_Central_Terminal_interior_-_DSC06459.JPG) by Daderot, CC0. Local [photo](../lens-correction/assets/station.jpg).
