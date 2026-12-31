# Mostread

Mostread helps a small public body fix the PDFs people really open, so that someone who can't see the page can read them.

## Who it is for

The clerk or web editor of a small town, school district or library who looks after hundreds of PDFs: agendas, minutes, permit forms, notices and budgets. They have no accessibility staff, and a quote for every page is out of reach.

## The job

1. **Bring the list.** Drop in PDFs, or a ZIP of them. Add the download report from the website (a CSV from Google Analytics, a spreadsheet, or the web server's own log).
2. **See what matters.** Documents are put in order of real use. Each one lands in a pile: fix, look at the rule, or offer to take down. The federal rule has exceptions for some old documents. Mostread shows its words and a named person decides.
3. **Fix it.** Mostread reads each page and writes the structure a screen reader needs: headings, paragraphs, lists, tables, links, form labels, pictures, reading order, title and language. A scan is read into text on the user's own computer.
4. **Check it.** The page is shown with every block outlined in reading order. The person changes what is wrong, describes each picture, and can read or hear the document the way a screen reader gives it.
5. **Pass it on.** A named person approves. The fixed PDF looks the same as before. A log lists what was changed, what was checked by the machine and what a person confirmed.

## What it never does

- It never says a document "complies". It says which machine checks passed and who checked the rest.
- It never writes a picture description and calls it done. Until a person writes or accepts one, the document isn't finished.
- It never decides that an exception applies.
- It never changes how a page looks. If the visible page is the problem, such as pale text, it says so.

## Acceptance criteria

1. A list of PDFs and a download report in each offered format (GA4 export, plain CSV, Excel, web server log) are matched, and documents with no match are listed, never dropped.
2. Documents are ordered by downloads, with the share of all downloads that the fixed ones cover.
3. The exceptions are shown in the rule's own words with a link. A person picks and is named. The dates come from one dated file with its source.
4. Headings, paragraphs, lists, tables, links, form fields and pictures are tagged, and each kind has a test on an ordinary document.
5. A fixed PDF looks the same: each page is drawn before and after, and the pictures are compared.
6. No text is lost: the text in the fixed file is the text that was in the original, and every piece is in the structure or marked as decoration.
7. A person can change the kind, order and description of every block, and undo. The next file reflects it.
8. A scan is read into text in the browser and the text lines up with the page.
9. The checks run on the finished file, not on our own notes. An independent checker (veraPDF) agrees on the measured set.
10. Nothing is approved while a picture has no description, a field has no label or a check fails without a written reason. The approver is named and the approved file never changes.
11. Files we can't handle (password, broken, too large) are refused with the reason and what to do.
12. Measured on the PDFs people download most from federal websites, half of them kept unseen: how well our headings, lists and tables match those tagged by the agencies, against the simple way.
13. One body never sees another's documents. The sample needs no account and is marked.
14. The journey works at 360 px and on a laptop with no serious axe findings.

## Out of scope for this version

Word, Excel and slides. Maths. Right-to-left languages. Changing colours or layout. Putting files back on the website. Embedding fonts that a file left out. Crawling a website.
