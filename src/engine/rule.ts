/** The federal web rule for state and local governments. Read at the sources below on the day given. */
export const rule = {
  read: "2026-12-31",
  sources: { sheet: { name: "Fact sheet, U.S. Department of Justice", url: "https://www.ada.gov/resources/2024-03-08-web-rule/" }, text: { name: "28 CFR Part 35, subpart H", url: "https://www.ada.gov/law-and-regs/regulations/title-ii-2010-regulations/" } },
  standard: "WCAG 2.1, Level A and AA",
  changed: "The dates were moved by one year in an interim final rule of April 20, 2026. A lawsuit filed in May 2026 asks a court to undo the move. Check the fact sheet before you plan around a date.",
} as const;
export const bodies = {
  large: { name: "50,000 people or more", date: "2027-04-26" }, small: { name: "Fewer than 50,000 people", date: "2028-04-26" }, special: { name: "A special district", date: "2028-04-26" },
} as const;
export type Body = keyof typeof bodies;
export const bodyNote = "A school district, library or department goes by the people counted for the city, county or town it belongs to. An independent school district uses its Small Area Income and Poverty Estimate.";

/** Each exception in the rule's own words. A person decides whether it fits. */
export const exceptions = {
  preexisting: { name: "Old document no longer in use", section: "35.201(b)", words: "Conventional electronic documents that are available as part of a public entity's web content or mobile apps before the date the public entity is required to comply with this subpart, unless such documents are currently used to apply for, gain access to, or participate in the public entity's services, programs, or activities.", ask: ["It was on the website before our date.", "Nobody uses it now to apply for, get or take part in anything we do."] },
  archived: { name: "Archived", section: "35.201(a) and 35.104", words: "Archived web content means web content that (1) Was created before the date the public entity is required to comply with subpart H of this part, reproduces paper documents created before the date the public entity is required to comply with subpart H, or reproduces the contents of other physical media created before the date the public entity is required to comply with subpart H; (2) Is retained exclusively for reference, research, or recordkeeping; (3) Is not altered or updated after the date of archiving; and (4) Is organized and stored in a dedicated area or areas clearly identified as being archived.", ask: ["It was made before our date.", "We keep it only for reference, research or records.", "It has not been changed since it was archived.", "It is in an area of the website that is marked as an archive."] },
  thirdparty: { name: "Posted by someone else", section: "35.201(c)", words: "Content posted by a third party, unless the third party is posting due to contractual, licensing, or other arrangements with the public entity.", ask: ["Someone outside our body posted it.", "They did not post it under a contract, licence or other arrangement with us."] },
  personal: { name: "About one person, and locked", section: "35.201(d)", words: "Conventional electronic documents that are: (1) About a specific individual, their property, or their account; and (2) Password-protected or otherwise secured.", ask: ["It is about one person, their property or their account.", "It is behind a password or otherwise secured."] },
} as const;
export type Exception = keyof typeof exceptions;

export type Seen = { name: string; paths: string[]; count: number | null; reported: boolean; fields: number; made: string | null };
export type Hint = { pile: "fix" | "look" | "down"; why: string };
/** Which pile to look in first. Never more than a hint: the person picks. */
export function hint(d: Seen, body: Body): Hint {
  const where = `${d.name} ${d.paths.join(" ")}`.toLowerCase(), due = bodies[body].date;
  if (d.made && d.made >= due) return { pile: "fix", why: "It was made after your date, so the exceptions for old documents can't apply." };
  if (d.fields) return { pile: "fix", why: "It is a form. People fill it in to get something from you." };
  if (/\b(form|application|apply|permit|licen[cs]e|registration|register|request|claim|enrol|enroll|appeal)/.test(where.replace(/[_-]/g, " "))) return { pile: "fix", why: "Its name sounds like something people use to apply for or take part in what you do." };
  if (/\barchived?s?\b/.test(where.replace(/[_/-]/g, " "))) return { pile: "look", why: "Its address says archive. The archive exception has four parts." };
  if (d.reported && !d.count) return { pile: "down", why: "Nobody opened it in your report. If you don't have to keep it online, taking it down is the cheapest fix." };
  const year = [...where.matchAll(/(?:^|\D)(19\d\d|20[0-3]\d)(?=\D|$)/g)].map((m) => +m[1]).sort().at(-1); if (year && year <= +due.slice(0, 4) - 3) return { pile: "look", why: `Its name says ${year}. If nobody uses it any more, an exception may fit.` };
  return { pile: "fix", why: "Nothing suggests that an exception fits." };
}
