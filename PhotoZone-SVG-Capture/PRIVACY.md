# PhotoZone SVG Capture privacy policy

Version 1.0.0 processes everything on your device. There is no account, analytics, advertising, remote processing or upload endpoint, and the developer receives no data.

## What the extension reads
When you start a capture, the extension gets temporary access to the page you are on. It reads the rendered structure, text, styles, images and fonts of the part you choose, and builds an SVG from them. It does not read cookies, passwords, tokens or browsing history. A capture contains whatever is visible on the page, which can include personal information. Typed form values show as dots by default, password fields are always hidden, and elements with `data-private` or `data-sensitive` become blank boxes. Review a capture before sharing it.

## Network requests
Pages are captured from what the browser already loaded. When a picture or font cannot be read directly, the library asks the page's own loader first. If you turn on the optional "all websites" permission, the extension may download that file from its original address without cookies and embed it. No captured content is sent anywhere. Opening the Guide or an external link visits that destination normally.

## Permissions
- `activeTab` and `scripting` start a capture on the tab you choose, when you ask.
- `storage` keeps your settings on this device.
- Optional access to all websites is requested only when you press the button in Settings. You can remove it at any time.

## Data kept on your device
Settings are kept until you reset them or uninstall. The last six captures are kept in the extension's local database so the studio can reopen them. Use Reset everything in Settings or remove the extension to delete them. Downloaded and copied files are under your control.

## Library
The npm package performs no network requests of its own, collects nothing and stores nothing.

Developer: PhotoZone Graphy, https://photozonegraphy.com
