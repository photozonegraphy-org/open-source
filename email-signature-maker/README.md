# PhotoZone Email Signature Studio

[Standalone editor](https://opensource.photozonegraphy.com/email-signature-maker/) · [Website edition](https://photozonegraphy.com/tools/email-signature-maker) · [MIT license](LICENSE)

![Signature editor with fictional contact details](preview.png)

## Create and install a signature

Choose New signature for a blank contact, or edit the fictional example and replace its links. Add a name, contact details, profile URLs, action button and optional footer. Choose from six layouts and seven system font stacks. The HTML uses inline styles and presentation tables.

Use Signature → Copy signature to put HTML and plain text on the clipboard. Paste into the signature settings of your mail app, set defaults for new messages and replies, and send a test to yourself. Clipboard access needs a supported secure context and permission. You can also download an HTML document, open it and copy the rendered signature. The HTML tab copies source code.

See the [Gmail instructions](https://support.google.com/mail/answer/8395?hl=en) or [Outlook instructions](https://support.microsoft.com/en-us/outlook/mail/how-to-add-and-change-an-email-signature-in-outlook). Mail apps can sanitize markup, remove embedded images, change fonts or adjust colors. The character count measures generated HTML. Preview modes approximate a narrow window and dark paper without simulating a specific app.

## Images and projects

Choose, drop or paste a browser-decodable JPEG, PNG, WebP or AVIF up to 16 MiB and 32 megapixels. Crop, reposition or fit the whole image into a 240-pixel square. Save a PNG to insert directly into an email client if needed. Use images you have permission to distribute.

A hosted logo uses an HTTPS address. The preview substitutes initials without contacting the host. Opening exported HTML, pasting it elsewhere or reading a message may cause the image host to receive requests. Verify hosted URLs before sharing.

Save project writes JSON with your personal contact, style and the selected flattened crop or hosted address. Open project replaces the editor session. A saved crop cannot restore pixels outside it. Team contacts are excluded. Keep downloads and clipboard content private.

## Team workflow

Download the UTF-8 sample CSV. Keep name and email, then add optional columns using the sample headings. Quoted fields, embedded commas and doubled quotes are supported. Import up to 100 contacts and 500 KiB. Each person receives their own contact fields and links from the CSV. All entries share the current style and any selected image. Use initials for individual marks. Select a contact for preview or My details to return to the personal editor.

The ZIP includes a numbered HTML file, text file and vCard 4.0 per person. The uncompressed output budget is 24 MiB. Split large batches or use a hosted image. The editor does not send mail or change account settings.

## Development

Serve the repository root over HTTP or HTTPS and open /email-signature-maker/. The editor uses [shared photo input](../shared/photo-input.js), [base styles](../luminosity-masks/studio.css), [Manrope](../focus-stacking/assets/manrope-LICENSE.txt) and [JSZip](../business-card-maker/vendor/jszip-LICENSE.md). The website edition includes shared site analytics and navigation. No processing service or model is required.

Run `node test.cjs` and `node browser.cjs` from this directory with Node 24, Playwright Core and Chrome. Set CHROME_CHANNEL to msedge for Edge. PO_SITE optionally points to the website wrapper and PO_OUT to an existing screenshot directory. The browser suite intercepts network requests and inspects the clipboard payload using a test double. It does not log in to an email provider.
