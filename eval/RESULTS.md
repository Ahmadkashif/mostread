# Measured results, December 31, 2026, and again January 2, 2027

**What we compared with.** PDFs from United States federal websites that already have tags. We hid the tags, read the pages, and compared our draft with what the agency had written.

**The split.** The files were put in two halves before the reading was designed. One half was used while building. The other half was left alone and scored after the engine and the scoring script were fixed. It was scored a second time on January 2, 2027, after the change below. The change was made with made-up pages and the first half only, and nothing was adjusted after the second score.

**The simple way.** Bigger text than the body is a heading. A line that starts with a bullet or a number is a list item. A wide gap between words makes a table. Text is read from top to bottom.

| Average for one document | Built with (12) ours | Built with, simple | **Put aside (14) ours** | **Put aside, simple** |
|---|---:|---:|---:|---:|
| Headings | 66% | 45% | **58%** | 56% |
| List items | 80% | 53% | **78%** | 56% |
| Text in tables | 61% | 48% | **76%** | 46% |
| Reading order | 95% | 95% | **92%** | 92% |

**Headings and reading order did not beat the simple way** on the files put aside. Lists and tables did. The product says so, and asks a person to check every document.

## The change of January 2, 2027

Two columns of short lines, level with each other, used to become a table and were read straight across. Now Mostread looks at whether sentences go on in the line below on every side. If they do, it reads one column, then the next. If nothing on the page settles it, the table gets no heading cells, so the check stops there and a person decides.

| | Before | After |
|---|---:|---:|
| Made-up pages with columns of text, read in the right order | 0 of 9 | 9 of 9 |
| Made-up tables without lines, kept as tables | 12 of 12 | 12 of 12 |
| Files we built with (12): headings, lists, tables, order | 66, 80, 61, 95% | 66, 80, 61, 95% |
| Files put aside (14): headings | 57% | 58% |
| Files put aside: lists | 78% | 78% |
| Files put aside: **tables** | **78%** | **76%** |
| Files put aside: order | 92% | 92% |

**Where it got worse.** One file put aside, a tax form, lost its table of dependents: tables 18% to 0%, lists 39% to 34%, order 96% to 95%. Its headings went from 32% to 40%. One file we built with went from 69% to 70% on tables. No other file changed. The made-up pages are in `tests/side.ts`. They were drawn for this change, so they show that the fault is gone, not how often it happens in real files.

A score counts both what was missed and what was wrongly added (F1). Reading order is the share of neighbouring parts that come in the agency's order. Only the first 40 pages of each file are scored.

Each average covers only the documents that have such a part: 12 with headings, 8 with lists, 8 with tables. These are small numbers. One document can move an average by several points.

## The finished files, checked by other programs

| Check | Ten sample files | 15 files put aside |
|---|---|---|
| Pages drawn before and after, dots that differ | 0 | 0 |
| [veraPDF](https://verapdf.org/) PDF/UA-1, faults about headings, lists, tables or order | 0 | 0 |
| Same, fonts the source file left out | 2 files | 8 files |
| Same, letters the source file gives no meaning | 0 | 5 files |
| Same, form fields whose words a person still has to write | 1 file | 4 files |
| Same, a picture whose words a person still has to write | 1 file | 0 |
| Same, a letter that the font does not have | 0 | 1 file |
| Same, no PDF/UA label in the file | 10 files | 15 files |

We leave the PDF/UA label out on purpose. It is a claim that the file meets the whole standard, and we can't know that.

veraPDF reads structure. It can't tell whether a heading is really a heading, or whether a description is any good.

## What weakens this test

- 14 documents. All are federal, and a town's files are different.
- An agency's own tags are not always right. When theirs are poor, a good draft scores badly.
- Two of the largest files were refused, because they have more than 400 pages.
- Many federal sites did not let us download files, so the choice leans to the ones that did.
- **The first scores for the files put aside came before three later changes.** (1) A form field is now read next to the printed words beside it. (2) Bullets that a browser draws as small shapes are now seen as bullets. (3) A web address is no longer taken as the title. The score of January 2, 2027 includes all three. The 12 files we built with were scored again after all three, and every one of their numbers is the same as before.
- Nobody who uses a screen reader has tried the finished files yet.

## Repeat it

Put tagged PDFs in a folder, and run:

```sh
node eval/score.ts <folder> --each
```

The federal files are not in this repository.
