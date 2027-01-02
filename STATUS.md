# Status

Mostread, first version. Checked December 31, 2026. Port 5223.

## Acceptance criteria

| # | Criterion (full text in `docs/PRODUCT.md`) | State | Proof |
|---|---|---|---|
| 1 | Each kind of download report is matched, and nothing is dropped | Met | Unit tests: Google Analytics, CSV, semicolons, tabs, Excel, web server log. API test on what is missing |
| 2 | Order of downloads, and the share covered | Met | Unit and API tests, browser test |
| 3 | Exceptions in the rule's words, chosen by a named person | Met | API test goes through every exception with each answer missing in turn, and reads the log |
| 4 | Every kind of part is tagged, each tested on an ordinary document | Met | `tests/unit/read.test.ts` |
| 5 | A fixed file looks the same | Met | Every page of 25 files drawn before and after: 0 dots differ |
| 6 | No text is lost | Met | Unit tests, API test. The check runs on every finished file |
| 7 | Kind, order and words can be changed and undone | Met | API test and browser test for every kind of change and its undo |
| 8 | A scan is read in the browser, and the words sit on the page | Met | Browser test. It also checks that nothing is sent to another site |
| 9 | Checks run on the finished file, and an independent checker agrees | Met | veraPDF on 25 files: no fault with headings, lists, tables or order. The faults it found are in `eval/RESULTS.md` |
| 10 | Nothing is approved with a gap, the approver is named, and an approved file never changes | Met | API test tries every way to change an approved file |
| 11 | Files we can't handle are refused with the reason | Met | Unit, API and browser tests: password, broken, too large, not a PDF, empty |
| 12 | Measured on federal PDFs, half of them unseen, against the simple way | **Met in part** | Tables 76% against 46%, lists 78% against 56%. **Headings (58% against 56%) and reading order (92% against 92%) did not beat it** |
| 13 | One body never sees another's documents. The sample is marked | Met | `tests/api/isolation.test.ts` tries every address |
| 14 | The journey at 360 px and on a laptop, no serious axe findings | Met | Browser tests, axe on every page. **Not tried by a person who uses a screen reader** |

## Measured

From a clean copy on December 31, 2026:

- Unit and API tests: 201 of 201 passed on January 2, 2027, in the working folder. Type check clean. `npm audit`: 0 vulnerabilities.
- Browser tests, laptop and 360 px phone: 26 of 26 passed on January 2, 2027. The page width is compared with the size asked for.
- `docker compose up --build`: builds, starts and answers `/api/health`.
- Lighthouse: home page performance 91 and 93, accessibility 100, 253 KB in all. Pricing 98 and 100, method 92 and 100.
- Comparison with agencies' own tags: `eval/RESULTS.md`.
- The app sends no usage data to the makers of its web framework or payment library (`tests/api/usage-data.test.ts`).

## Not done, and limits

- **Headings and order.** The draft is no better than a simple rule there. A person has to listen to every document before approving it, and the product asks for that.
- **Columns and tables.** Short words side by side, with no heading row and no numbers, could be either. They get no heading cells, so the check stops there and a person decides. One of the 14 federal files put aside, a tax form, lost a table it had before.
- **No reader test.** Machine checks can't say if a document makes sense. People who use screen readers should try finished files before launch. The product has a link for that.
- **Fonts.** A font that the source file left out stays left out, and letters without a meaning in the source are reported, not repaired.
- **Scans.** Printed English only.
- **Not covered.** Word, Excel, slides, maths, right-to-left languages, changing colours, and putting files back on the website.
- **Paying.** Card payment only, and only once keys are added. Towns that pay by purchase order have no such flow yet.
- **Legal pages.** The privacy and terms pages are drafts and need a lawyer.
- **The rule.** Dates and exceptions were read on the date in the product. A court case could change the dates.
