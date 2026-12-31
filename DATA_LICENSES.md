# Data and licences

| What | Where from | Terms |
|---|---|---|
| The rule's dates, exceptions and words | [28 CFR Part 35](https://www.ada.gov/law-and-regs/regulations/title-ii-2010-regulations/) and the [fact sheet](https://www.ada.gov/resources/2024-03-08-web-rule/), ada.gov, read December 31, 2026 (`src/engine/rule.ts`) | Works of the United States government |
| Names and numbers of the success criteria | [WCAG 2.1](https://www.w3.org/TR/WCAG21/), W3C. The checks are in our own words, with a link to each criterion (`src/engine/check-list.ts`) | Facts, with the source named |
| Test files | Tagged PDFs from federal websites, used only to measure (`eval/RESULTS.md`) | Not copied here |
| Prices of other services | The pages linked in `docs/MARKET.md` | Facts, with the source named |
| Sample town, its people, documents and pictures | Made up and drawn by us (`scripts/town.ts`). Phone numbers are from the range kept for fiction | Ours |
| Word reader for scans, `tesseract.js` and `tesseract.js-core` | Project Naptha, and the Tesseract authors | Apache License 2.0 |
| English data for it, `@tesseract.js-data/eng` | The Tesseract authors' trained data | Package: MIT. Trained data: Apache License 2.0 |
| PDF drawing in the browser, `pdfjs-dist` | Mozilla | Apache License 2.0 |
| Atkinson Hyperlegible Next, through `@fontsource-variable/atkinson-hyperlegible-next` | Braille Institute of America | SIL Open Font License 1.1 |
| Overpass, through `@fontsource/overpass` | Delve Withrington, Dave Bailey, Thomas Jockin | SIL Open Font License 1.1 |
| Logo | Drawn for Mostread | Ours |

Packages are listed in `package-lock.json` with their licences. All are used unchanged. The build copies the scan reader and the PDF drawing code into `public/parts`, so a visitor's browser gets them from this server and from nowhere else.
