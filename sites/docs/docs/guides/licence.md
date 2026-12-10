---

title: What the Apache-2.0 licence means for your project
sidebar_label: Licence
description: A plain-words guide to what MapCairn's Apache-2.0 licence lets you do and asks of a project that uses the SDK.
---

# What the Apache-2.0 licence means for your project

For people who know MIT or GPL-3.0 and want to know what MapCairn's licence lets them do and what it asks of them. It is not legal advice. The licence text is the only authority, so if your project matters, read the [LICENSE](https://github.com/MapCairn/mapcairn/blob/main/LICENSE) file and ask your own lawyer.

## The short version

- MapCairn is licensed under Apache-2.0, a permissive open-source licence. You may use it, change it, sell a product built on it and charge for services that run it, in a closed-source or an open-source project.
- You do not have to publish the source of your app, or offer it to the people who use it.
- When you pass the SDK on, with or without changes, you must include a copy of the licence and keep its notices. The sections below say which.
- Each contributor grants a patent licence for their contribution. It ends for you if you sue someone over a patent in the SDK.
- The licence gives no right to use the MapCairn name or logo.

Versions published before the licence changed keep the licence they were published under, AGPL-3.0-only.

## How it compares

|                                                            | MIT                                   | Apache-2.0                                                                       | GPL-3.0                                                                                                                                |
| ---------------------------------------------------------- | ------------------------------------- | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Commercial use and charging for it                         | Yes                                   | Yes                                                                              | Yes                                                                                                                                    |
| Use in a closed-source product you distribute              | Yes                                   | Yes                                                                              | No: the combined work must be GPL-3.0                                                                                                  |
| What you must do when you distribute                       | Keep the copyright and licence notice | Keep notices, include the licence and the NOTICE file, mark your changes         | Offer the source of the combined work under GPL-3.0, keep notices, include the licence, mark your changes                              |
| What you must do when you only run it as a network service | Nothing                               | Nothing                                                                          | Nothing                                                                                                                                |
| Patents                                                    | Silent                                | Express grant from contributors, which ends if you sue over a patent in the work | Express grant from contributors (section 11); suing over a patent in the program breaks the licence and can end it (sections 10 and 8) |

## What you must do when you pass the SDK on

You pass the SDK on when you give people a copy: a package, a bundle, or an app that includes it, including one your server sends to people's browsers. Section 4 of the licence then asks you to:

- give each recipient a copy of the licence;
- mark the files you changed and pass on, so it is clear they differ from the original;
- keep the copyright, patent, trademark and attribution notices in the source form of the files you pass on;
- carry over the readable content of the `NOTICE` file, if there is one, in a `NOTICE` file, in the documentation or on a screen of your app, wherever your own notices appear. It is for information and does not change the licence.

You may add your own copyright to your changes and offer them under other terms, as long as your use of the work meets these conditions. The bundles that ship with the SDK, and the `@mapcairn/map` package, list the third-party licences they contain in `THIRD-PARTY-NOTICES.md`; keep that file with them.

## Mixing it with other licences

- **MIT, BSD and ISC code** combines freely with it.
- **GPL-3.0 code** may include MapCairn. The combined work is then offered under GPL-3.0, and MapCairn's own files keep Apache-2.0.
- **GPL-2.0-only code** cannot be combined with it, because the patent terms do not fit.
- **Your own code** can be under any licence, closed-source ones included.

## Patents and the name

Each contributor grants you a patent licence for their contribution (section 3). It ends for you if you start a patent lawsuit claiming that the SDK infringes a patent. Section 6 gives no right to use the MapCairn name or logo, except to describe where the SDK came from.

## Examples

| Your project                | What follows                                                                                                                                                         |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A hobby or open-source site | Your own code can be under any licence you like. Keep the licence and notices that arrive with the packages, and mark any SDK file you change and pass on.           |
| An internal tool            | You pass nothing on, so no duty applies. Once people outside your organisation receive it, read the section above.                                                   |
| A closed-source web service | Allowed. Include the licence and the `NOTICE` text with what you serve, for example on a page of third-party notices.                                                |
| A mobile app                | Allowed. Include the licence and notices in the app, for example in its about screen. Apache-2.0 has no source-offer duty; read the store's terms for anything else. |

## Contributing

To contribute code, documentation or other material, you offer it under Apache-2.0, as section 5 of the licence says, and you keep your copyright. [`CONTRIBUTING.md`](https://github.com/MapCairn/mapcairn/blob/main/.github/CONTRIBUTING.md) says how.

## What this guide is unsure about

- Where your own legal duty lies when you only run the SDK on a server and hand out nothing.
- How the licence fits with the terms of a particular app store or procurement contract.

For these, ask your own lawyer, and read the [`LICENSE`](https://github.com/MapCairn/mapcairn/blob/main/LICENSE) file: section 4 covers redistribution and section 3 the patent licence.
