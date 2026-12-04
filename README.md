# PhotoZone Graphy — Open Source

![License](https://img.shields.io/badge/License-MIT-green.svg)
![Open Source](https://img.shields.io/badge/Open%20Source-Yes-blue.svg)
![JavaScript](https://img.shields.io/badge/JavaScript-ES6+-F7DF1E.svg)
![HTML5](https://img.shields.io/badge/HTML-5-E34F26.svg)
![CSS3](https://img.shields.io/badge/CSS-3-1572B6.svg)
![Contributions Welcome](https://img.shields.io/badge/Contributions-Welcome-brightgreen.svg)

The official open-source software repository of **PhotoZone Graphy**, dedicated to developing accessible, privacy-conscious, and user-friendly digital tools for individuals, photographers, creators, developers, and businesses.

Our goal is to make everyday digital utilities freely accessible while promoting transparency, software independence, and collaborative development.

[Official Website](https://photozonegraphy.com) · [Explore Online Tools](https://photozonegraphy.com/tools) · [Help Centre](https://photozonegraphy.com/help/) · [Support Us](https://photozonegraphy.com/pricing/)

---

## About PhotoZone Graphy

PhotoZone Graphy is a digital platform focused on photography, creative technologies, digital services, and online utilities.

Through our open-source initiative, we aim to provide practical software solutions that anyone can explore, use, modify, improve, and self-host.

This repository serves as the central home for our open-source tools, source code, technical documentation, and community contributions.

## Our Mission

- Make useful digital tools accessible to everyone.
- Promote transparent and responsible software development.
- Prioritize user privacy and data protection.
- Reduce unnecessary dependence on external processing services.
- Encourage learning, experimentation, and community collaboration.
- Provide flexible and independently deployable software solutions.

## Open-Source Tools

Our open-source collection is being developed and expanded progressively.

| Tool | Description | Availability |
| --- | --- | --- |
| Image to PDF | Convert images into PDF documents with customizable page settings. | Source release planned |
| PDF to Image | Convert PDF pages into image files. | Planned |
| Image Compressor | Reduce image file sizes. | Planned |
| Image Resizer | Resize images to custom dimensions. | Planned |
| Image Converter | Convert images between supported file formats. | Planned |

Explore our online utilities at:

**https://photozonegraphy.com/tools**

Each published tool will have its own directory, source files, dependency information, and technical documentation.

## Key Principles

Our open-source tools are developed around the following principles:

- **Open Source:** Accessible source code under an open-source license.
- **Privacy Conscious:** Minimize unnecessary collection and transmission of user data.
- **Browser-Based:** Utilize modern browser technologies wherever practical.
- **Client-Side Processing:** Perform supported operations locally on the user's device whenever possible.
- **Self-Hosting:** Allow users and developers to deploy supported tools independently.
- **Accessibility:** Develop intuitive interfaces for a broad range of users.
- **Transparency:** Clearly document dependencies, limitations, and processing methods.
- **Community Driven:** Welcome feedback, improvements, and responsible contributions.

## Technologies

Depending on the individual application, our tools may use:

| Technology | Purpose |
| --- | --- |
| HTML5 | Application structure and interfaces |
| CSS3 | Styling and responsive design |
| JavaScript | Application logic and functionality |
| Canvas API | Image processing and manipulation |
| File API | Browser-based file handling |
| Web APIs | Native browser functionality |
| Open-source libraries | Specialized processing and additional functionality |

Individual tool documentation identifies its specific technologies, dependencies, and licensing requirements.

## Privacy and Data Processing

Privacy is an important consideration in the development of PhotoZone Graphy's tools.

Where supported, file processing is performed directly within the user's browser, reducing the need to transmit files to remote processing servers.

Processing methods, external dependencies, network requirements, and privacy-related limitations may vary between applications. Please refer to the documentation of each individual tool for specific information.

The open-source versions of our tools may differ from their hosted versions on the official PhotoZone Graphy website.

For information about our official website's data handling practices, please review our [Privacy Policy](https://photozonegraphy.com/legal/privacy-policy).

## Repository Structure

The repository follows a modular structure, with each published application maintained in its own directory.

```text
open-source/
├── .github/
├── img-to-pdf/
│   ├── index.html
│   ├── assets/
│   │   ├── css/
│   │   ├── js/
│   │   ├── images/
│   │   └── libs/
│   └── README.md
├── .gitignore
├── LICENSE
└── README.md
```

The structure above illustrates the intended organization of the repository as tools are released.

## Getting Started

### Prerequisites

Depending on the selected tool, you may need:

- A modern web browser.
- Git, if cloning the repository.
- A local web server, where required.
- Additional dependencies specified in the individual tool's documentation.

### Clone the Repository

```bash
git clone https://github.com/photozonegraphy-org/open-source.git
```

Navigate to the repository:

```bash
cd open-source
```

Open the directory of an available tool and follow its README instructions.

### Running Locally

For tools that support static hosting, you may start a local development server using Python:

```bash
python -m http.server 8000
```

Then open the following address in your browser:

```text
http://localhost:8000
```

Navigate to the directory of the desired tool.

### Self-Hosting

Supported tools can be deployed using static web hosting platforms or your own web server, subject to their individual requirements.

Possible hosting environments include:

- GitHub Pages
- Cloudflare Pages
- Netlify
- Vercel
- Apache
- Nginx
- Personal or organizational web servers

Refer to the individual tool documentation for deployment instructions.

## Third-Party Dependencies

Some applications use third-party open-source libraries, fonts, icons, and other software components.

These components remain the property of their respective copyright holders and are distributed under their applicable licenses.

Users and contributors must comply with the relevant third-party licensing and attribution requirements when using, modifying, or redistributing the software.

## Contributing

We welcome contributions from developers, designers, researchers, testers, and members of the open-source community.

You can contribute by:

- Reporting bugs and technical issues.
- Suggesting new features and improvements.
- Improving application performance.
- Enhancing accessibility and user experience.
- Improving technical documentation.
- Fixing security vulnerabilities through responsible disclosure.
- Developing new tools and functionality.

### Contribution Workflow

1. Fork this repository.
2. Create a new branch for your changes.
3. Implement and test your improvements.
4. Commit your changes with a descriptive message.
5. Submit a pull request for review.

Please ensure that your contributions respect existing licensing requirements and do not introduce unnecessary security or privacy risks.

## Bug Reports and Feature Requests

If you encounter a bug or have a suggestion, please use the repository's GitHub Issues section.

[Report an Issue](https://github.com/photozonegraphy-org/open-source/issues)

When reporting an issue, include relevant information such as:

- Tool name.
- Browser and operating system.
- Steps to reproduce the issue.
- Expected and actual behavior.
- Relevant screenshots or error messages.

Please do not include confidential information, credentials, or sensitive personal files in public issues.

## Security

We take software security and responsible vulnerability disclosure seriously.

If you discover a potential security vulnerability, please avoid disclosing sensitive technical details through public GitHub issues.

Contact us privately through our [official contact page](https://photozonegraphy.com/contact).

## Support PhotoZone Graphy

Our open-source initiative is intended to make useful digital tools accessible while encouraging innovation and collaboration.

If you find our tools helpful, consider supporting the continued development, maintenance, and improvement of our software through our official paid products and services.

| Service | Official Link |
| --- | --- |
| PhotoZone Memberships | [Explore Memberships](https://photozonegraphy.com/membership/) |
| PhotoZone Cloud | [Cloud Pricing](https://photozonegraphy.com/pricing/cloud) |
| PhotoZone Transfer | [Transfer Pricing](https://photozonegraphy.com/pricing/transfer) |
| Other Paid Services | [View All Services](https://photozonegraphy.com/pricing/) |

You can also support us by starring this repository, sharing our tools, reporting issues, contributing code, and recommending our projects to others.

Financial support is entirely optional and is not required to exercise the rights granted under the applicable open-source license.

## License

The original software in this repository is licensed under the **MIT License**, unless otherwise specified.

You are permitted to use, copy, modify, merge, publish, distribute, sublicense, and sell copies of the software, subject to the conditions of the applicable license.

See the [LICENSE](LICENSE) file for the complete license terms.

Third-party components remain subject to their respective licenses.

## Brand and Trademark Notice

The open-source license applies to the software covered by that license. It does not automatically grant permission to use PhotoZone Graphy's name, logos, trademarks, or other brand identifiers in a manner that implies official affiliation, endorsement, or sponsorship.

Third-party distributions and modified versions should not misrepresent themselves as official PhotoZone Graphy products.

## Disclaimer

The software is provided "AS IS", without warranty of any kind, express or implied, as described in the applicable license.

Users are responsible for evaluating the suitability of the software for their intended purposes.

## Official Links

| Resource | URL |
| --- | --- |
| Official Website | https://photozonegraphy.com |
| Online Tools | https://photozonegraphy.com/tools |
| GitHub Organization | https://github.com/photozonegraphy-org |
| Help Centre | https://photozonegraphy.com/help/ |
| About Us | https://photozonegraphy.com/about |
| Contact Us | https://photozonegraphy.com/contact |
| Terms & Conditions | https://photozonegraphy.com/legal/terms |
| Privacy Policy | https://photozonegraphy.com/legal/privacy-policy |

---

## Acknowledgements

We appreciate the developers, maintainers, contributors, and open-source communities whose work helps make modern software development possible.

Thank you for supporting PhotoZone Graphy's open-source initiative.

<div align="center">

**Developed and maintained by PhotoZone Graphy Team**

[Official Website](https://photozonegraphy.com) · [GitHub](https://github.com/photozonegraphy-org) · [Support Us](https://photozonegraphy.com/pricing/)

Copyright © 2026 PhotoZone Graphy.

</div>
