# Market

Checked on December 31, 2026. These facts come from web search results seen that day. We did not open the vendors' pages, unless a line says so.

## Who buys

The clerk, web editor or ADA coordinator of a small public body: a town, a school district, a library or a water district. They look after hundreds of PDFs and have no accessibility staff.

- The United States has 35,705 cities, villages and townships, 12,546 school districts and 39,555 special districts ([St. Louis Fed](https://www.stlouisfed.org/publications/regional-economist/2024/march/local-governments-us-number-type), from the 2022 Census of Governments).
- The federal web rule gives bodies with 50,000 people or more until April 26, 2027. Smaller ones and special districts have until April 26, 2028 ([fact sheet](https://www.ada.gov/resources/2024-03-08-web-rule/), opened).
- **The dates can move.** They were moved once in April 2026. The National Federation of the Blind has sued to undo that, which would bring the need forward. A further delay would push it back.

**Our estimate of the bodies we can reach.** We found no count of small bodies with a large pile of PDFs and nobody to fix them. We assume 15% of towns (about 5,400) and 20% of school districts (about 2,500). That is about **8,000**. Both shares are guesses. We left special districts out, because many have hardly any documents.

## What they use now

| Choice | What it does | Public price |
|---|---|---|
| People at a service, such as [Accessible.org](https://accessible.org/services/pdf-remediation/) | They fix the file for you | $4 to $11.50 a page for most files, more for complex ones |
| Automatic service, such as [CASO Comply](https://casocomply.com/pricing) | Tags files in bulk | $0.30 a page. $1.80 with more automatic work. From $12 with a person checking |
| Desktop tools: Equidox, CommonLook | A trained person fixes files by hand | By quote. No public price found |
| Agenda systems with an accessible reader, such as [CivicPlus](https://www.civicplus.com/) with DocAccess | Shows agendas another way, for its own customers | No public price found |
| Adobe Acrobat and time | Everything by hand | The licence, and staff who know tags |

It is a crowded field and the price of automatic tagging is falling. **We don't try to be the cheapest tagger.**

**How we aim to be better for one group.** A small body that can't pay for every page and can't tell where to start. Mostread puts the files in order of real downloads, asks about the rule's exceptions, lets an untrained person correct the draft, and keeps a log with names. An automatic service gives back a file and no reader. A person at a service is still better for long, complex documents, and for a body with money and no staff time.

## Price

These numbers are **our estimate**, not a survey. We reasoned that:

- $99 a month is $1,188 a year. At $4 to $11.50 a page, that buys 100 to 300 pages at a service.
- Many small bodies let a department sign for about a thousand dollars a year. We have not checked how many.
- The customer's own time is part of the cost. That keeps the number of buyers low even at $49.

| Price a month | Share of 8,000 | Paying customers | Revenue a month | After cost to serve |
|---:|---:|---:|---:|---:|
| $49 | 3.5% | 280 | $13,720 | $10,920 |
| **$99** | 2.5% | 200 | $19,800 | $17,800 |
| $149 | 1.5% | 120 | $17,880 | $16,680 |
| **$249** | 0.9% | 72 | $17,928 | $17,208 |
| $399 | 0.5% | 40 | $15,960 | $15,560 |

![Paying customers at five prices](price.svg)

**Supply.** One more customer costs about $10 a month: $3 of card fees at $99, about $2 for hosting and storage, and about $5 for help. Scans are read in the customer's own browser, so they cost us nothing. The fixed work is following the rule and testing with new kinds of files, about two days a month. At any of these prices we would gladly serve everyone who asks, so demand sets the price.

**We chose $99 for up to 500 documents and $249 for up to 5,000.** From $99 to $249 the money left over is nearly the same in our estimate, closer than our guesses are exact. So we took the lowest of them for one town, because more customers teach us more, and kept $249 for counties and districts with far more files. The risk is that a town fixes its top fifty files and stops. Watch how many add new agendas in the third month.

## The first 100

Where they gather: state municipal clerks' associations, state municipal leagues, school business officials' associations and state library agencies. Start with **town clerks in New England and New York**, where small towns post agendas and minutes as PDFs every week.

State library agencies and regional planning agencies come next. One can bring ten bodies.

**First message to a town, for the owner to send:**

> Subject: The PDFs people open most on your site
>
> Hello [name],
>
> Do you know which ten PDFs on [town]'s website get opened most? In our made-up sample town the first three get most of the visits, and I think real towns look much the same.
>
> We made a tool that puts your files in that order, drafts the structure a screen reader needs, and lets you correct and sign off each one. You don't need to know what a tag is.
>
> There is a sample town to try, with no account: [link]
>
> May I fix your three most opened files with you in one hour, free? You keep the files. I want to see where it gets things wrong.
>
> [your name]

**First message to a state library agency or clerks' association:**

> Hello [name],
>
> Your members have until 2027 or 2028 to make new web documents readable with a screen reader. Most can't pay for every page. We made a tool that starts with the files people really open. I would like to try it with three of your members, free for 60 days, and give you what we learn, good and bad. May I show you in 15 minutes?
>
> [your name]

Then: pay five people who use screen readers to try twenty finished files, and publish what they found, whatever it shows.

## What still needs the owner

- A domain and hosting, an email account that can send (SMTP), and an address for the contact page.
- A Stripe account with two prices, and a way to take purchase orders. Billing by invoice is not built.
- A trademark search for the name.
- A lawyer to read the privacy and terms pages and the words around the exceptions.
- People who use screen readers to test finished files. We used machine checks only.
- Someone to look at the federal rule every month until the court case is over.
