# Depth of Field Calculator

- Website edition https://photozonegraphy.com/tools/depth-of-field
- Standalone edition https://opensource.photozonegraphy.com/depth-of-field/
- Source https://github.com/photozonegraphy-org/open-source/tree/main/depth-of-field

Free browser tool for photographers. Estimate near and far focus limits, depth of field, hyperfocal distance, horizontal angle of view and frame coverage. Compare f-stops or enter the closest and farthest subjects to find a focus distance and suggested aperture. The landscape illustration shows relative defocus at three distances.

Choose from eight representative sensor formats or enter custom dimensions. Use actual focal length in millimetres and subject distances in metres or feet. The default acceptable circle of confusion scales from 0.03 mm on full frame. A custom threshold is available.

Read focal length, aperture and subject distance locally from supported EXIF metadata. No login or image upload is required. The image supplies settings only. Export a PNG field card, a CSV aperture table or a printout. Results are thin-lens estimates and exclude diffraction, pupil asymmetry and focus breathing.

## Using the calculator

Select a preset or enter your lens settings. Hyperfocal tracks changes to the lens and blur threshold. Infinity sets a fixed focus at infinity. Click either active button again to return to the last manual distance. Pin a setup to compare its limits with those from a second lens or aperture.

The flowers and mountains use the near and far subject inputs in Plan a sharp range. The cabin uses the preset subject distance or a distance read from EXIF. Click a subject to focus there. Display blur is exaggerated and the framing of the illustration stays fixed. The field card and comparison table contain computed numbers.

Use the file picker or drop an original photo of up to 64 MB onto the calculator. Missing tags leave their controls unchanged. Confirm the sensor and actual focus distance before using the results.

## Optical model

All lens calculations use millimetres. The focus distance s is measured from the thin lens. For focal length f, aperture N and permitted blur diameter c, let h = f² / (N c). The hyperfocal distance is h + f. The near and far limits are s h / (h + s − f) and s h / (h − s + f). At or beyond hyperfocal focus the far limit is infinity. At infinity focus the near limit is h.

For subjects at a and b, equal defocus is obtained at s = 2 / (1/a + 1/b), with 1/b taken as zero at infinity. The solver chooses the first listed f-number at least as large as f² (s/a − 1) / (c (s − f)). Your lens may have a different aperture range. The CSV keeps the same focus distance across rows.

See [Photographic Optics, chapter 1](https://iopscience.iop.org/book/mono/978-0-7503-2558-5/chapter/bk978-0-7503-2558-5ch1) for the depth of field model. Verify critical focus in camera, particularly at close distances.

## Running locally

Serve the repository root as a static site and open /depth-of-field/. Keep the [shared stylesheet](../luminosity-masks/studio.css), [Manrope font](../focus-stacking/assets/manrope-LICENSE.txt) and [ExifReader](../exif-photo-border/vendor/exif-reader.js) at their current paths. The website edition loads editor assets from the open-source domain and includes the usual navigation and site analytics. The calculator does not send photo contents to a server.

## Tests

Run `node engine.test.cjs` in this directory. For browser coverage run `node browser.cjs` with playwright-core and Chrome installed. Set DF_SITE to the absolute path of the website HTML for the website checks. Browser requests are intercepted with local files. The test creates one JPEG with known EXIF rational values and a second without EXIF.

[MIT license](LICENSE)
