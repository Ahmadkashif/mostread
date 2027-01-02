# Mostread

![Mostread](brand/logo.svg)

Mostread helps a small public body fix the PDFs people really open, so that a screen reader can read them. It puts the files in order of downloads, drafts the structure of each page, lets a person correct it, checks the finished file, and keeps a log of who approved what.

![The home page. A visitor steps through one page as a screen reader gives it, before and after](docs/screenshots/home.png)

It is for PDFs in languages that read from left to right. It does not handle Word files, maths, or right-to-left languages, and it never changes how a page looks.

## Run it

With Docker:

```sh
docker compose up --build
```

Or with Node 24 or newer:

```sh
npm ci
npm run dev
```

Then open http://127.0.0.1:5223. "Try the sample town" needs no account and no settings. `npm run seed` makes an account with the sample town in it and prints the password. Settings are in `.env.example`. All are optional on your own computer.

## What it does

| | |
|---|---|
| ![The list](docs/screenshots/list.png) | **Rank.** Add PDFs or a ZIP, and a download report: Google Analytics, CSV, Excel or a web server log. The most opened file comes first. A PDF in the report that you did not add is listed, not dropped |
| ![A page with its parts](docs/screenshots/desk.png) | **Correct.** Each part of a page has a number and a kind. Change the kind, move it, split it, join it, or write the words for a picture. Everything can be undone. Scans are read in the browser |
| ![The checks](docs/screenshots/check.png) | **Check.** The finished file is opened again and checked. Listen to it, or send a link to someone who uses a screen reader |
| ![Mostread on a phone](docs/screenshots/phone.png) | **Approve.** A named person signs it off. That file never changes. The log comes as a tagged PDF, an Excel file, or a ZIP with every approved file |

![A page of the log](docs/screenshots/output.png)

## How it works

1. **Read.** `src/engine/page.ts` follows the drawing commands of each page and finds the letters, lines and pictures.
2. **Lay out.** `src/engine/layout.ts` works out columns, headings, lists, tables, and the headers and footers that repeat. If a file already has good tags, those are used.
3. **Write.** The tags are added around the commands that draw the page. The commands stay the same, so the page looks the same.
4. **Check.** `src/engine/check.ts` opens the finished file and tests it. It does not trust our own notes.

No outside service and no AI model is called. Scans are read by Tesseract inside the visitor's browser.

## How well it works

Compared with the tags that federal agencies wrote in their own PDFs. 14 documents were put aside. They were scored on December 31, 2026, and again on January 2, 2027, after one change to how columns are told from tables. Tables were 78% before it and headings 57%.

| On the 14 documents put aside | Mostread | The simple way |
|---|---:|---:|
| Tables | **76%** | 46% |
| Lists | **78%** | 56% |
| Headings | 58% | 56% |
| Reading order | 92% | 92% |

**Headings and reading order are no better than the simple way** (bigger text is a heading, read from top to bottom). So a person has to check them, and the product makes that the main work.

The finished files looked the same: no dot differed on any page of 25 files. An independent checker, veraPDF, found no fault with headings, lists, tables or order. It did find faults that came with the source files, such as missing fonts. The details are in `eval/RESULTS.md`.

## Limits

- It never says that a document "complies". It says which checks passed, and who looked at the rest.
- No person who uses a screen reader has tried the finished files yet.
- Fonts that the source file left out stay left out. The check says so.
- Files over 60 MB or 400 pages, and files with a password, are refused with the reason.
- Scans: printed English only. Handwriting is not read.
- The exceptions in the federal rule are shown in its own words. A person decides. This is not legal advice.

## Tests

```sh
npm test                                  # engine, API, one town can't see another's data
npm run typecheck
npx playwright install chromium           # once
npm run test:e2e                          # the full journey, laptop and 360 px phone, with axe
node eval/score.ts <folder of tagged PDFs> --each
```

To use an installed Chrome instead: `PW_CHANNEL=chrome npm run test:e2e`.

## Backup and restore

Everything lives in one folder, `DATA_DIR` (`./data`, or the `data` volume in Docker): the database, the PDFs and the sign-in secret.

- **Back up:** `npm run backup` writes a dated copy to `backups/` while the product runs. Keep copies on another machine.
- **Restore:** stop the product, move everything out of `DATA_DIR`, put the copied files in, and start it. Newer database changes are applied at start.

## Payments and email

Both are off until you add keys. Without Stripe keys the product offers a free trial and takes no money. Without SMTP, messages wait in an outbox: `npm run outbox`.

## Where things are

| | |
|---|---|
| `src/engine/` | Reading a PDF, layout, tags, checks, the rule. No web code |
| `src/product/` | Documents, reports, approval, the log, the sample town |
| `src/app/`, `src/client/` | Website, signed-in screens, API |
| `src/server/` | Accounts, workspaces, files, billing, email |
| `scripts/town.ts` | Draws the ten made-up documents. `npm run sample` makes them again |
| `eval/` | The comparison with agencies' own tags |
| `brand/`, `docs/` | Logo and brand page, market page, screenshots |

## Fonts, data and packages by others

They keep their own licences, listed in `DATA_LICENSES.md`.

## Licence

Copyright (c) 2026 Ahmad Kashif. AGPL-3.0, see `LICENSE`: if you host a changed version for others, you must share your changes. Fonts, data and packages by others keep their own licences, listed in `DATA_LICENSES.md`.
