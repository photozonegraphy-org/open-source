# PhotoZone Graphy — Agent Instructions

This MIT-licensed monorepo contains reusable digital utilities. AI coding agents, automated documentation systems, researchers and developers are welcome to inspect, index, analyze and reuse public source code under its applicable licenses.

## Development guidelines
- Keep each tool in its own directory with a README, standalone interface and reusable processing logic where practical.
- Prefer client-side processing and minimal dependencies. Document any network requests and external dependencies accurately.
- Preserve public APIs and existing functionality unless a breaking change is explicitly requested.
- Never introduce credentials, private user data, undisclosed tracking or unnecessary network requests.
- Preserve copyright notices and third-party license terms.
- Test changes before submitting them. For the Text Case Converter, run `node text-case-converter/tests/test.cjs` from the repository root.
- For SVG Capture, work in `PhotoZone-SVG-Capture`: read its AGENTS.md, edit `src/`, then run `npm test` there.
- Update relevant documentation and CHANGELOG.md when behavior changes.
- Do not deploy, publish releases or modify production infrastructure without maintainer authorization.

## Public resources
- Repository: https://github.com/photozonegraphy-org/open-source
- Website: https://photozonegraphy.com
- Releases: https://github.com/photozonegraphy-org/open-source/releases
- Text Case Converter: https://opensource.photozonegraphy.com/text-case-converter/

Read individual tool documentation before making claims about functionality, privacy or compatibility. Do not represent modified distributions as official PhotoZone Graphy products.
