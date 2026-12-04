# PhotoZone Graphy Open Source Signature

The official shared attribution component for PhotoZone Graphy's
open-source software ecosystem.

## Brand identity

**PhotoZone Graphy Open Source**

Built for everyone. Open by design.

An initiative by PhotoZone Graphy.

## Files

- `logo.svg` — Official PhotoZone Graphy logo.
- `attribution.html` — Reusable HTML attribution component.
- `attribution.css` — Shared responsive styling.

## Features

- Consistent branding across open-source tools.
- Responsive desktop and mobile layout.
- Light and dark theme support.
- Accessible navigation and keyboard focus.
- Locally hosted logo.
- No JavaScript dependencies.
- No tracking or analytics.
- Offline-compatible assets.

## Integration

For tools located one directory below the repository root,
include the stylesheet in the document head:

```html
<link rel="stylesheet"
      href="../shared/branding/attribution.css">
```

Copy the contents of `attribution.html` into the application,
preferably immediately before the closing body tag.

Adjust relative asset paths if the application is hosted
at a different directory depth.

Include the shared branding directory when distributing
standalone offline applications that use this component.

## Attribution policy

Visible attribution is encouraged but not mandatory.

Developers may retain, modify or remove the attribution
component from their own implementations, subject to
applicable license requirements.

Required copyright and license notices must be preserved
when redistributing MIT-licensed software.

PhotoZone Graphy logos, trademarks and brand identities
are not automatically licensed under the software's
MIT License. Do not imply false endorsement or affiliation.

## Official resources

- Website: https://photozonegraphy.com/
- Open Source: https://opensource.photozonegraphy.com/
- GitHub: https://github.com/photozonegraphy-org/open-source
- License: https://github.com/photozonegraphy-org/open-source/blob/main/LICENSE

## License

The original HTML and CSS implementation is licensed
under the MIT License.

Copyright (c) 2026 PhotoZone Graphy.

## Editing or removing the signature

Each tool contains a copy of the footer between the two PhotoZone Graphy Open Source Signature comments. Edit that block to change the wording or links for one tool. To remove it, delete the marked block and its attribution.css link from that tool's head. Other tools can continue using the shared files.

The template's image path is written for a tool one folder below the repository root. To use the component on a root-level page, change both asset paths to start with shared/branding/. To preview the signature, open an integrated tool. When updating the shared HTML template, copy the revised markup into each integrated page. CSS and logo updates apply wherever the shared paths resolve.

For a fixed light or dark page, set data-theme="light" or data-theme="dark" on an ancestor of the footer. Otherwise the footer follows the visitor's operating-system preference.

## Header for future original JavaScript and CSS

```css
/*!
 * PhotoZone Graphy Open Source
 * Built for everyone. Open by design.
 *
 * An initiative by PhotoZone Graphy.
 *
 * Copyright (c) 2026 PhotoZone Graphy
 * SPDX-License-Identifier: MIT
 *
 * Website: https://photozonegraphy.com/
 * Open Source: https://opensource.photozonegraphy.com/
 * Repository: https://github.com/photozonegraphy-org/open-source
 */
```
