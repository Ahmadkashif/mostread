# Measured results, December 31, 2026

**What we compared with.** PDFs from United States federal websites that already have tags. We hid the tags, read the pages, and compared our draft with what the agency had written.

**The split.** The files were put in two halves before the reading was designed. One half was used while building. The other half was left alone and scored once, after the engine and the scoring script were fixed.

**The simple way.** Bigger text than the body is a heading. A line that starts with a bullet or a number is a list item. A wide gap between words makes a table. Text is read from top to bottom.

| Average for one document | Built with (12) ours | Built with, simple | **Put aside (14) ours** | **Put aside, simple** |
|---|---:|---:|---:|---:|
| Headings | 66% | 45% | **57%** | 56% |
| List items | 80% | 53% | **78%** | 56% |
| Text in tables | 61% | 48% | **78%** | 46% |
| Reading order | 95% | 95% | **92%** | 92% |

**Headings and reading order did not beat the simple way** on the files put aside. Lists and tables did. The product says so, and asks a person to check every document.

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
- **The scores for the files put aside came before three later changes.** (1) A form field is now read next to the printed words beside it. (2) Bullets that a browser draws as small shapes are now seen as bullets. (3) A web address is no longer taken as the title. We did not score those files again. The 12 files we built with were scored again after all three, and every one of their numbers is the same as before.
- Nobody who uses a screen reader has tried the finished files yet.

## Repeat it

Put tagged PDFs in a folder, and run:

```sh
node eval/score.ts <folder> --each
```

The federal files are not in this repository.
