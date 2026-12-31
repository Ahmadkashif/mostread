/** A machine can settle some of the rule. A person has to settle the rest. */
export type Result = { id: string; state: "pass" | "fail" | "person" | "none"; found: string; pages: number[] };
type Rule = { id: string; name: string; why: string; wcag: string; must: boolean };
const T = "https://www.w3.org/WAI/WCAG21/Understanding/";
export const rules = [
  { id: "tags", name: "The file has a structure", why: "Without it a screen reader guesses the order and can't move by heading.", wcag: "1.3.1", must: true },
  { id: "all", name: "Every word is in the structure or marked as decoration", why: "Words left out are skipped or read at the wrong place.", wcag: "1.3.1", must: true },
  { id: "words", name: "The letters can be read as text", why: "Some fonts hide which letter each shape stands for, so the reader says nonsense.", wcag: "1.1.1", must: true },
  { id: "title", name: "The file has a title and shows it", why: "It is the first thing a person hears when the file opens.", wcag: "2.4.2", must: true },
  { id: "language", name: "The language is set", why: "It decides how the words are pronounced.", wcag: "3.1.1", must: true },
  { id: "headings", name: "Headings start at the top level and skip none", why: "People move through a long file by its headings.", wcag: "1.3.1", must: true },
  { id: "pictures", name: "Every picture has a description", why: "A person has to say if the words are right.", wcag: "1.1.1", must: true },
  { id: "lists", name: "Lists are built as lists", why: "The reader says how many items there are.", wcag: "1.3.1", must: true },
  { id: "tables", name: "Tables have heading cells and full rows", why: "Each figure is read with the heading it belongs to.", wcag: "1.3.1", must: true },
  { id: "links", name: "Every link has words", why: "A person hears where it goes before following it.", wcag: "2.4.4", must: true },
  { id: "fields", name: "Every form field has a label", why: "Without one the reader only says edit.", wcag: "4.1.2", must: true },
  { id: "tab", name: "The Tab key follows the structure", why: "It should move through links and fields in reading order.", wcag: "2.4.3", must: true },
  { id: "open", name: "The file lets screen readers in", why: "Some protected files block them.", wcag: "4.1.2", must: true },
  { id: "bookmarks", name: "A long file has bookmarks", why: "They give a way in besides turning pages.", wcag: "2.4.5", must: false },
  { id: "contrast", name: "Text is dark enough against white paper", why: "Changing this means changing the page, so it is done in the program that made it.", wcag: "1.4.3", must: false },
  { id: "order", name: "The reading order makes sense", why: "Only a person can say. Read it through once, or listen to it.", wcag: "1.3.2", must: false },
] as const satisfies readonly Rule[];
export type RuleId = (typeof rules)[number]["id"];
const pagesFor: Record<string, string> = { "1.1.1": "non-text-content", "1.3.1": "info-and-relationships", "1.3.2": "meaningful-sequence", "1.4.3": "contrast-minimum", "2.4.2": "page-titled", "2.4.3": "focus-order", "2.4.4": "link-purpose-in-context", "2.4.5": "multiple-ways", "3.1.1": "language-of-page", "4.1.2": "name-role-value" };
export const linkFor = (wcag: string) => T + pagesFor[wcag];

