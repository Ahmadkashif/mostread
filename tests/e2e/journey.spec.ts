import { expect, type Page, test } from "@playwright/test";
import { strFromU8, unzipSync } from "fflate";
import { kinds } from "../../src/engine/kinds.ts";
import { exceptions } from "../../src/engine/rule.ts";
import { readBack } from "../papers";
import { checkPage, lastMail, linkIn, newEmail, openMenu, password, signIn, signUp } from "./helpers";

const S = "src/product/sample/", tight = (t: string) => t.replace(/\s/g, "");

// Each test has its own address, so the sign-up limit does not stop the tests.
let address = 0;
test.beforeEach(async ({ context }, info) => { await context.setExtraHTTPHeaders({ "x-forwarded-for": `10.${info.project.name === "phone" ? 2 : 1}.${info.workerIndex}.${++address}` }); });
const watch = (page: Page) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  return errors;
};
const bytes = async (page: Page, click: () => Promise<void>) => { const w = page.waitForEvent("download"); await click(); const d = await w, parts: Buffer[] = []; for await (const c of await d.createReadStream()) parts.push(c as Buffer); return { name: d.suggestedFilename(), data: Buffer.concat(parts) }; };
/** Adds files and opens the first one, when it has been read. */
const add = async (page: Page, ...files: string[]) => {
  await page.getByLabel("Add PDFs, or a ZIP of them").setInputFiles(files.map((f) => S + f));
  await expect(page.getByText(`${files.length} added.`)).toBeVisible({ timeout: 60_000 });
};
const openPaper = async (page: Page, name: string) => {
  await page.locator(".ranked li", { hasText: name }).getByRole("link").click();
  await page.waitForURL("**/app/papers/**");
  await expect(page.getByRole("tab", { name: "Pages" })).toBeVisible({ timeout: 60_000 });
};
const said = (page: Page, t: string) => expect(page.locator(".desk-bar [role=status]")).toContainText(t);
const drawn = (page: Page) => expect(page.locator(".sheet[data-ready]")).toBeVisible({ timeout: 30_000 });
const inOrder = (page: Page) => page.locator(".order li").allInnerTexts();

test("a town ranks its files, fixes one, has it tried, approves it and hands over the log", async ({ page, browser }) => {
  test.setTimeout(240_000);
  const errors = watch(page), email = await signUp(page, "Dana", "Alder Mills");
  await expect(page.getByRole("heading", { name: "Start with your files" })).toBeVisible();
  await add(page, "recycling-guide.pdf", "master-plan-2009.pdf", "dog-license-form.pdf");
  await page.getByLabel("Add a download report").setInputFiles({ name: "events.csv", mimeType: "text/csv", buffer: Buffer.from("File name,Event count\n/files/recycling-guide.pdf,60\n/files/dog-license-form.pdf,30\n/files/hours.pdf,10\n") });
  await expect(page.locator(".ranked li").first()).toContainText("60 downloads");
  await expect(page.locator(".ranked li")).toHaveCount(3);
  await expect(page.getByText("0% of downloads now open an approved file")).toBeVisible();
  await expect(page.getByRole("link", { name: "1 PDF in your report is not here yet" })).toBeVisible();
  await expect(page.getByText("Being read")).toHaveCount(0, { timeout: 60_000 });
  await checkPage(page);

  // The picture has no words, so nobody can approve yet.
  await openPaper(page, "recycling-guide.pdf"); await drawn(page); await checkPage(page);
  await page.getByRole("tab", { name: "Check and approve" }).click();
  await expect(page.getByText("This has to be fixed before anyone can approve.")).toBeVisible({ timeout: 30_000 });
  await page.getByLabel("I read or listened").check(); await page.getByLabel("The words for each picture").check();
  await expect(page.getByRole("button", { name: "Approve this file" })).toBeDisabled();
  await checkPage(page);
  await page.getByRole("tab", { name: "Pages" }).click();
  await page.getByRole("button", { name: "1 part needs words" }).click();
  await page.getByLabel("What does the picture show?").fill("Three bins at the curb: blue, green and grey");
  await page.getByRole("button", { name: "Save words" }).click(); await said(page, "Words saved.");
  await expect(page.getByRole("button", { name: /needs words/ })).toHaveCount(0);
  await page.getByRole("tab", { name: "Listen" }).click();
  await expect(page.locator(".listen li", { hasText: "Three bins at the curb" })).toBeVisible({ timeout: 30_000 });
  await checkPage(page);

  // Someone who uses a screen reader tries it, without an account.
  await page.getByRole("tab", { name: "Check and approve" }).click();
  await page.getByRole("button", { name: "Make a link" }).click();
  const url = await page.locator("[data-part=share] a").first().innerText(), other = await browser.newContext({ viewport: page.viewportSize() }), visitor = await other.newPage(), res = await visitor.goto(url);
  expect(res!.headers()["x-robots-tag"]).toContain("noindex");
  await checkPage(visitor);
  const draft = await bytes(visitor, () => visitor.getByRole("link", { name: /PDF/ }).first().click()); expect((await readBack(draft.data)).alts).toContain("Three bins at the curb: blue, green and grey");
  await visitor.getByLabel("What you found").fill("I could move by heading."); await visitor.getByLabel("Your name (optional)").fill("Sam"); await visitor.getByRole("button", { name: "Send" }).click();
  await expect(visitor.getByText("Thank you. They can read it now.")).toBeVisible();
  await page.reload(); await expect(page.getByText("I could move by heading.")).toBeVisible();
  await page.getByRole("button", { name: "Switch off" }).click(); await expect(page.getByRole("button", { name: "Make a link" })).toBeVisible();
  expect((await visitor.goto(url))!.status()).toBe(404); await other.close();

  // Title, then the name under it.
  await page.getByLabel("Title, read first when the file opens").fill("Recycling in Alder Mills"); await page.getByRole("button", { name: "Save", exact: true }).click(); await expect(page.getByText("Saved.")).toBeVisible({ timeout: 30_000 });
  await page.getByLabel("I read or listened").check(); await page.getByLabel("The words for each picture").check(); await page.getByRole("button", { name: "Approve this file" }).click();
  await expect(page.getByRole("heading", { name: /^Approved by Dana on/ })).toBeVisible(); await checkPage(page);
  const file = await bytes(page, () => page.getByRole("link", { name: "Download the fixed PDF" }).click()), read = await readBack(file.data);
  expect(file.name).toMatch(/recycling-guide.*\.pdf$/); expect(read).toMatchObject({ title: "Recycling in Alder Mills", lang: "en-US" }); expect(read.roles.H1).toBe(1); expect(tight(read.text)).toContain("Whatgoesintherecyclingbin");

  // The old plan is an exception, but only when every part is true.
  await page.goto("/app"); await expect(page.getByText("60% of downloads now open an approved file")).toBeVisible(); await openPaper(page, "master-plan-2009.pdf");
  if (!(await page.getByLabel("An exception in the rule applies").isVisible())) await page.locator(".paper-head summary").click();
  await page.getByLabel("An exception in the rule applies").check(); await page.getByLabel("Which one?").selectOption("archived"); await page.getByLabel("Why does it fit?").fill("Kept only for reference since the 2019 plan");
  await page.getByRole("button", { name: "Save the decision" }).click(); await expect(page.locator(".pile [role=alert]")).not.toBeEmpty();
  for (const q of exceptions.archived.ask) await page.getByLabel(q).check(); await checkPage(page);
  await page.getByRole("button", { name: "Save the decision" }).click(); await expect(page.getByText(/^Decided by Dana on/)).toBeVisible(); await expect(page.locator(".paper-head")).toContainText("28 CFR 35.");

  await page.goto("/app/log"); await checkPage(page);
  const log = tight((await readBack((await bytes(page, () => page.getByRole("link", { name: "Log as PDF" }).click())).data)).text); for (const t of ["Recycling in Alder Mills", "Approved by Dana", "I could move by heading.", "Kept only for reference", exceptions.archived.words, "hours.pdf"]) expect(log).toContain(tight(t));
  const book = await bytes(page, () => page.getByRole("link", { name: "Log as Excel" }).click()); expect(book.name).toMatch(/\.xlsx$/); expect(strFromU8(unzipSync(book.data)["xl/worksheets/sheet3.xml"])).toContain("hours.pdf");
  const zip = await bytes(page, () => page.getByRole("link", { name: "The approved file and the log" }).click()); expect(Buffer.from(unzipSync(zip.data)["fixed/recycling-guide.pdf"])).toEqual(file.data);
  await page.goto("/app/history"); await expect(page.getByText(/recycling-guide\.pdf/).first()).toBeVisible();

  // Forget the password, and find the work still there.
  await openMenu(page); await page.getByRole("button", { name: "Sign out" }).click(); await page.waitForURL("**/");
  await page.goto("/forgot"); await page.getByLabel("Email").fill(email); await page.getByRole("button", { name: "Send me a link" }).click(); await expect(page.getByText("a link is on its way")).toBeVisible();
  await page.goto(linkIn(lastMail(email))); await page.getByLabel("New password").fill("a brand new password"); await page.getByRole("button", { name: "Save new password" }).click(); await page.waitForURL("**/sign-in?reset=1");
  await signIn(page, email, "a brand new password"); await expect(page.locator(".ranked li")).toHaveCount(3);
  // The zone came from the browser when the workspace was made.
  await page.goto("/app/settings"); const zone = page.getByRole("combobox", { name: "Time zone" }); await expect(zone).toHaveValue(await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone));
  await zone.selectOption("America/Los_Angeles"); await page.getByRole("button", { name: "Save time zone" }).click(); await expect(page.getByText("Saved.")).toBeVisible(); await page.reload(); await expect(zone).toHaveValue("America/Los_Angeles");
  expect((await bytes(page, () => page.getByRole("link", { name: "Download everything" }).click())).name).toMatch(/\.zip$/);
  await page.getByRole("button", { name: "Delete workspace" }).click(); await page.getByRole("button", { name: "Yes, delete workspace" }).click(); await page.waitForURL("**/welcome");
  expect(errors.filter((e) => !e.includes("400 (Bad Request)"))).toEqual([]);
});

test("every change to a page works on the screen and can be undone", async ({ page }) => {
  test.setTimeout(180_000);
  const errors = watch(page); await signUp(page); await add(page, "budget-summary-2027.pdf"); await openPaper(page, "budget-summary-2027.pdf"); await drawn(page);
  page.on("dialog", (d) => d.accept());
  const first = await inOrder(page), pick = (n: number) => page.locator(".order button").nth(n).click(), at = first.findIndex((t) => /^List/i.test(t)), text = first.findIndex((t) => /^Text/i.test(t));
  // The box on the page and the line in the list are the same part.
  await page.locator(".part").first().click(); await expect(page.locator(".order button").first()).toHaveAttribute("aria-pressed", "true");
  await pick(text); let n = 0;
  for (const [k, name] of Object.entries(kinds)) { if (k === "Field" || k === (await page.getByLabel("This part is").inputValue())) continue; await page.getByLabel("This part is").selectOption(k); await said(page, `Now ${name.toLowerCase()}.`); n++; }
  await expect(page.getByRole("button", { name: `Undo (${n})` })).toBeVisible();
  for (; n > 0; n--) { await page.getByRole("button", { name: `Undo (${n})` }).click(); await expect(page.getByRole("button", { name: n > 1 ? `Undo (${n - 1})` : "Undo", exact: true })).toBeVisible(); await said(page, "Undone"); }
  expect(await inOrder(page)).toEqual(first);
  await pick(1); await page.getByRole("button", { name: "Read earlier" }).click(); await said(page, "Read earlier now."); expect((await inOrder(page))[0]).toBe(first[1]);
  await page.getByRole("button", { name: "Read later" }).click(); await said(page, "Read later now."); expect(await inOrder(page)).toEqual(first);
  await pick(at); await page.getByRole("button", { name: "Split", exact: true }).click(); await page.locator(".split button").first().click(); await said(page, "Split in two."); await expect(page.locator(".order li")).toHaveCount(first.length + 1);
  await pick(at); await page.getByRole("button", { name: "Join with the next part" }).click(); await said(page, "Joined."); await expect(page.locator(".order li")).toHaveCount(first.length);
  await pick(first.findIndex((t) => /^Table/i.test(t))); await page.getByLabel("What is the table about?").fill("Spending by department"); await page.getByRole("button", { name: "Save words" }).click(); await said(page, "Words saved.");
  await page.getByLabel("Heading columns").fill("0"); await page.getByRole("button", { name: "Set headings" }).click(); await said(page, "Heading cells saved."); await expect(page.locator(".mini th[scope=row]")).toHaveCount(0); await checkPage(page);
  await page.getByText("These parts were read from the page").click(); await page.getByRole("button", { name: "Read the page again" }).click(); await expect.poll(() => inOrder(page), { timeout: 30_000 }).toEqual(first);
  await page.getByRole("button", { name: /This page is right/ }).click(); await expect(page.getByText("Looked at by")).toBeVisible();
  expect(errors).toEqual([]);
});

test("numbers stand beside the parts, and frames go round the words", async ({ page }) => {
  await signUp(page); await add(page, "recycling-guide.pdf"); await openPaper(page, "recycling-guide.pdf"); await drawn(page);
  const at = await page.locator(".sheet").evaluate((s) => { const box = s.getBoundingClientRect(); return [...s.querySelectorAll(".part")].map((p) => { const f = p.getBoundingClientRect(), n = p.querySelector("span")!.getBoundingClientRect(); return { left: f.left - box.left, right: f.right - box.left, top: f.top - box.top, n: n.right - f.left, width: box.width }; }); });
  for (const p of at) expect(p.n, "the number ends where the frame starts").toBeLessThanOrEqual(1);
  // The picture is 60 points from both sides of a page that is 612 wide, so its frame has the same space left and right.
  const pic = at[2], edge = (60 / 612) * pic.width; expect(Math.abs(edge - pic.left - 3)).toBeLessThan(1); expect(Math.abs(pic.right - (pic.width - edge) - 3)).toBeLessThan(1);
  await checkPage(page);
});

test("a scan is read in the browser, and its words sit on the page", async ({ page }) => {
  test.setTimeout(180_000);
  const errors = watch(page), away: string[] = []; page.on("request", (r) => { if (!r.url().startsWith("http://127.0.0.1") && !/^(blob|data):/.test(r.url())) away.push(r.url()); });
  await signUp(page); await add(page, "water-main-notice.pdf"); await openPaper(page, "water-main-notice.pdf"); await expect(page.getByRole("heading", { name: "This page is a picture of text" })).toBeVisible(); await checkPage(page);
  await page.getByRole("button", { name: "Read the words" }).click(); await expect(page.locator(".order li").first()).toBeVisible({ timeout: 120_000 }); await expect(page.locator(".order")).toContainText(/water/i); await drawn(page); await checkPage(page);
  await page.getByRole("tab", { name: "Listen" }).click(); await expect(page.locator(".listen li").first()).toBeVisible({ timeout: 30_000 }); expect(away).toEqual([]); expect(errors).toEqual([]);
});

test("a form: the label has to be written before anyone can approve", async ({ page }) => {
  await signUp(page); await add(page, "dog-license-form.pdf"); await openPaper(page, "dog-license-form.pdf"); await page.getByRole("button", { name: "1 part needs words" }).click();
  await page.getByLabel("What goes in this field?").fill("Dog's color"); await page.getByRole("button", { name: "Save words" }).click(); await said(page, "Words saved."); await page.getByRole("tab", { name: "Check and approve" }).click();
  await expect(page.getByRole("button", { name: "Approve this file" })).toBeVisible({ timeout: 30_000 }); await expect(page.getByText("This has to be fixed before")).toHaveCount(0); await checkPage(page);
});

test("files that can't be used say why", async ({ page }) => {
  await signUp(page); const box = page.getByLabel("Add PDFs, or a ZIP of them"), give = (name: string, text: string) => box.setInputFiles({ name, mimeType: "application/pdf", buffer: Buffer.from(text) });
  await give("notes.pdf", "only words"); await expect(page.locator(".add [role=alert]").first()).toContainText("notes.pdf:");
  await give("broken.pdf", "%PDF-1.4 nothing"); await expect(page.locator(".ranked li", { hasText: "broken.pdf" })).toContainText(/broken|damaged|can't/i, { timeout: 30_000 });
  await page.getByLabel("Add a download report").setInputFiles({ name: "r.csv", mimeType: "text/csv", buffer: Buffer.from("a,b\n1,2") }); await expect(page.getByText(/No PDF names/)).toBeVisible(); await checkPage(page);
  await page.locator(".ranked li", { hasText: "broken.pdf" }).getByRole("link").click(); await expect(page.getByText("The file was not changed.")).toBeVisible(); await checkPage(page);
  await page.getByRole("button", { name: "Delete this document" }).click(); await page.getByRole("button", { name: /^Yes/ }).click(); await page.waitForURL("**/app"); await expect(page.locator(".ranked li")).toHaveCount(0);
});

test("invite a colleague, who can work but not delete the workspace", async ({ page, browser }) => {
  await signUp(page); await add(page, "aviso-agua-falls-road.pdf"); const guest = newEmail("guest"); await page.goto("/app/settings");
  await page.getByLabel("Size").selectOption("large"); await page.getByLabel("Who should people write to").fill("access@example.com"); await page.getByRole("button", { name: "Save", exact: true }).last().click(); await expect(page.getByText("Saved.")).toBeVisible();
  await page.getByLabel("Email of the person to invite").fill(guest); await page.getByRole("button", { name: "Invite", exact: true }).click(); await expect(page.getByText(guest)).toBeVisible();
  const other = await browser.newContext({ viewport: page.viewportSize() }), theirs = await other.newPage(); await theirs.goto(linkIn(lastMail(guest))); await expect(theirs.getByRole("heading", { name: "Join Alder Mills" })).toBeVisible(); await checkPage(theirs);
  await theirs.getByLabel("Your name").fill("Guest"); await theirs.getByLabel("Password").fill(password); await theirs.getByRole("button", { name: "Create account and join" }).click(); await expect(theirs.locator(".ranked li")).toHaveCount(1); await theirs.goto("/app/settings"); await expect(theirs.getByRole("button", { name: "Delete workspace" })).toHaveCount(0); await expect(theirs.getByText("An owner can change it.")).toBeVisible();
  // After an approval only an owner can delete the document, or a report that lists it. The colleague reads whom to ask.
  await page.goto("/app"); await page.getByLabel("Add a download report").setInputFiles({ name: "events.csv", mimeType: "text/csv", buffer: Buffer.from("File name,Event count\n/files/aviso-agua-falls-road.pdf,60\n") }); await expect(page.locator(".ranked li").first()).toContainText("60 downloads");
  await openPaper(page, "aviso-agua-falls-road.pdf"); const url = page.url().split("#")[0]; expect(await page.evaluate(async (u) => (await fetch(`/api/papers/${u.split("/").pop()}/approve`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ order: true, pictures: true, reasons: {} }) })).status, url)).toBe(200);
  await theirs.goto(url); await expect(theirs.getByText(/its files are kept as proof\. Only an owner can delete it\. Ask /)).toBeVisible(); await expect(theirs.getByRole("button", { name: "Delete this document" })).toHaveCount(0); await checkPage(theirs);
  await theirs.goto("/app/report"); await expect(theirs.getByText(/it stays as proof when you add newer ones\. Only an owner can delete it\. Ask /)).toBeVisible(); await expect(theirs.getByRole("button", { name: "Delete this report" })).toHaveCount(0); await checkPage(theirs);
  await page.goto("/app/report"); await expect(page.getByRole("button", { name: "Delete this report" })).toBeVisible();
  // A newer report is used from now on. The one that lists the approved document stays, and only an owner sees a button for it.
  await page.getByLabel("Add a download report").setInputFiles({ name: "newer.csv", mimeType: "text/csv", buffer: Buffer.from("File name,Event count\n/files/other.pdf,5\n") }); await expect(page.getByText("newer.csv").first()).toBeVisible(); await page.getByText("1 earlier report kept", { exact: true }).click(); await expect(page.locator("details[open]").getByRole("button", { name: "Delete" })).toBeVisible(); await checkPage(page);
  await theirs.reload(); await theirs.getByText("1 earlier report kept", { exact: true }).click(); await expect(theirs.locator("details[open]").getByText(/events\.csv, added by /)).toBeVisible(); await expect(theirs.locator("details[open]").getByRole("button")).toHaveCount(0);
  await page.goto(url); await expect(page.getByRole("button", { name: "Delete this document" })).toBeVisible();
  // Opened again: the approved file stays, everyone can download it, and only an owner can delete it.
  await page.getByRole("tab", { name: "Check and approve" }).click(); await page.getByRole("button", { name: "Open it again" }).click(); const kept = page.getByRole("link", { name: /^Approved by .* on / }); await expect(kept).toBeVisible(); await expect(page.locator(".versions")).toContainText(/\d+ checks? passed, /); await checkPage(page);
  await theirs.goto(url); expect((await bytes(theirs, () => theirs.getByRole("link", { name: /^Approved by .* on / }).click())).name).toMatch(/^aviso-agua-falls-road approved \d{4}-\d\d-\d\d\.pdf$/); await expect(theirs.locator(".versions").getByRole("button")).toHaveCount(0); await checkPage(theirs);
  await page.locator(".versions").getByRole("button", { name: "Delete" }).click(); await page.getByRole("button", { name: /^Yes/ }).click(); await expect(kept).toHaveCount(0); await other.close();
});

test("the sample town fills every screen", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watch(page); await page.goto("/"); await page.getByRole("button", { name: "Try the sample town" }).first().click(); await page.waitForURL("**/app"); await expect(page.getByText("This is sample data")).toBeVisible(); await expect(page.locator(".ranked li")).toHaveCount(10); await checkPage(page);
  for (const [v, n] of [["To do", 0], ["Approved", 0], ["Not fixing", 0]] as const) { await page.getByRole("navigation", { name: "Which documents" }).getByRole("link", { name: v }).click(); await expect(page.getByRole("link", { name: v })).toHaveAttribute("aria-current", "page"); expect(await page.locator(".ranked li").count(), v).toBeGreaterThan(n); }
  for (const path of ["report", "log", "history", "settings"]) { await page.goto(`/app/${path}`); await expect(page.getByText(/None yet|No report yet|^None\.$/)).toHaveCount(0); await checkPage(page); }
  for (const file of ["select-board-agenda", "town-news", "aviso-agua", "building-permit", "planning-board"]) { await page.goto("/app"); await openPaper(page, file); await drawn(page); await expect(page.locator(".part").first()).toBeVisible(); await checkPage(page); }
  expect(errors).toEqual([]);
});

test("the live pieces on the home page answer", async ({ page }) => {
  const errors = watch(page); await page.goto("/"); const say = page.locator(".saying p"), next = page.locator(".reader").getByRole("button", { name: "Next" });
  await expect(say).toContainText("1 of"); const raw = await say.innerText(); await next.click(); await expect(say).toContainText("2 of"); await page.locator(".reader").getByText("With tags").click(); await expect(say).toContainText("1 of"); expect(await say.innerText()).not.toBe(raw);
  while (await next.isEnabled()) await next.click(); await page.locator(".reader").getByRole("button", { name: "Back" }).click();
  await page.getByLabel(/^Fix the first/).fill("5"); await expect(page.locator(".cover-play li[data-in]")).toHaveCount(5);
  for (const e of Object.values(exceptions)) { await page.locator(".sorter").getByText(e.name, { exact: true }).click(); await expect(page.locator(".sorter [role=status]")).toContainText("Not yet"); for (const q of e.ask) await page.locator(".sorter").getByLabel(q).check(); await expect(page.locator(".sorter [role=status]")).toContainText("may fit"); }
  await checkPage(page); expect(errors).toEqual([]);
});

test("on a phone the links are behind one Menu button", async ({ page }, info) => {
  await page.goto("/");
  const button = page.getByRole("button", { name: "Menu", exact: true }), link = page.locator("header.top").getByRole("link", { name: "Help" });
  if (info.project.name !== "phone") { await expect(button).toBeHidden(); await expect(link).toBeVisible(); return; }
  await expect(link).toBeHidden();
  expect((await page.locator("header.top").boundingBox())!.height).toBeLessThan(80);
  await button.click(); await checkPage(page);
  await page.keyboard.press("Escape"); await expect(link).toBeHidden(); await expect(button).toBeFocused();
  await button.click(); await link.click();
  await page.waitForURL("**/help");
});

test("the contact form saves a message", async ({ page }) => {
  await page.goto("/contact");
  await page.getByLabel("Your name").fill("Sam");
  await page.getByLabel("Email").fill("sam@example.com");
  await page.getByLabel("Message").fill("Hello there");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(page.getByText("Your message is saved")).toBeVisible();
});

test("wrong password says so", async ({ page }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("nobody@example.com");
  await page.getByLabel("Password").fill("not the password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Invalid email or password" })).toBeVisible();
});

test("every page is accessible and fits the screen", async ({ page }) => {
  test.setTimeout(120_000);
  for (const path of ["/", "/how-it-works", "/method", "/pricing", "/help", "/contact", "/privacy", "/terms", "/sign-up", "/sign-in", "/forgot", "/reset", "/no-such-page"]) { await page.goto(path); await checkPage(page); }
  await signUp(page);
  for (const path of ["/app", "/app/report", "/app/log", "/app/history", "/app/settings", "/app/account"]) { await page.goto(path); await checkPage(page); }
});
