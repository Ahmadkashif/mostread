// The made-up town's PDFs, drawn here so that everything in them is ours. Run by scripts/sample.ts and by the tests.
import { createCanvas } from "@napi-rs/canvas";
import PDFDocument from "pdfkit";
import { join } from "node:path";

const face = (w: 400 | 700) => join(import.meta.dirname, `../node_modules/@fontsource/overpass/files/overpass-latin-${w}-normal.woff`);
type Doc = InstanceType<typeof PDFDocument>;
type Info = { size?: [number, number]; title?: string; made?: string; tagged?: boolean; plain?: boolean; lang?: string };
/** Draws a letter-size PDF without tags, as most programs still save it. */
export async function draw(run: (d: Doc) => void, { title = "", made = "2026-11-02", tagged = false, plain = false, lang, size }: Info = {}): Promise<Uint8Array> {
  const d = new PDFDocument({ size: size ?? "LETTER", margin: 60, bufferPages: true, info: { Title: title, CreationDate: new Date(`${made}T15:00:00Z`) }, ...(tagged ? { tagged: true, lang: lang ?? "en-US", displayTitle: true, pdfVersion: "1.7" as const } : {}) });
  const parts: Uint8Array[] = []; const done = new Promise<void>((ok) => { d.on("data", (c: Uint8Array) => parts.push(c)); d.on("end", () => ok()); });
  if (plain) { d.registerFont("r", "Times-Roman"); d.registerFont("b", "Times-Bold"); } else { d.registerFont("r", face(400)); d.registerFont("b", face(700)); }
  d.font("r").fontSize(11); run(d); d.end(); await done;
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { all.set(p, at); at += p.length; } return all;
}
const INK = "#1a1a1a";
const h = (d: Doc, size: number, t: string, colour = INK) => { d.moveDown(size > 16 ? 0.2 : 0.7).font("b").fontSize(size).fillColor(colour).text(t).font("r").fontSize(11).fillColor(INK).moveDown(0.3); };
const p = (d: Doc, t: string) => d.text(t, { lineGap: 2 }).moveDown(0.6);
const bullets = (d: Doc, items: string[], x = 60, w = 492) => { for (const t of items) { const y = d.y; d.text("•", x + 8, y, { lineBreak: false }); d.text(t, x + 24, y, { width: w - 24, lineGap: 2 }); d.moveDown(0.25); } d.x = x; d.moveDown(0.4); };
const numbered = (d: Doc, items: string[]) => { items.forEach((t, i) => { const y = d.y; d.text(`${i + 1}.`, 64, y, { lineBreak: false }); d.text(t, 88, y, { width: 464, lineGap: 2 }); d.moveDown(0.3); }); d.x = 60; d.moveDown(0.4); };
function table(d: Doc, widths: number[], rows: string[][], money = 1) {
  let y = d.y; rows.forEach((r, i) => { let x = 60; if (y > 690) { d.addPage(); y = 60; } if (i === 0) d.rect(60, y, widths.reduce((a, b) => a + b), 20).fill("#dfe6ee").fillColor(INK); d.font(i === 0 || r[0].startsWith("Total") ? "b" : "r").fontSize(10); r.forEach((c, k) => { d.text(c, x + 5, y + 5, { width: widths[k] - 10, align: k >= money ? "right" : "left", lineBreak: false }); x += widths[k]; }); d.moveTo(60, y + 20).lineTo(x, y + 20).lineWidth(0.5).strokeColor("#8a96a3").stroke(); y += 20; });
  d.x = 60; d.y = y + 14; d.font("r").fontSize(11);
}
const town = "Town of Fennick Falls";

export const agenda = () => draw((d) => {
  h(d, 22, "Select Board agenda"); p(d, `${town}. Tuesday, December 8, 2026, 6:30 pm. Town Hall, upper meeting room, 14 Mill Street.`);
  p(d, "The meeting is open to everyone. To ask for an interpreter or another kind of help, call 555-0142 by noon on the Monday before.");
  h(d, 15, "Opening"); numbered(d, ["Call to order and roll call", "Approve the minutes of November 24, 2026", "Public comment, three minutes for each speaker"]);
  h(d, 15, "Old business"); numbered(d, ["Bids for the Mill Street culvert. The highway superintendent will report on the three bids received and which parts of the work can wait until spring.", "Winter parking ban on Falls Road"]);
  h(d, 15, "New business"); numbered(d, ["Library roof: request for $18,400 from the building fund", "License renewals for 2027", "Date of the budget hearing"]);
  h(d, 15, "How to follow along"); p(d, "Papers for each item are at Town Hall and on the town website from the Friday before the meeting."); const y = d.y; d.fillColor("#0b4f8a").text("www.example.com/select-board", { link: "https://www.example.com/select-board", underline: true }); d.fillColor(INK); void y;
}, { made: "2026-12-04" });

const box = (d: Doc, name: string, x: number, y: number, w: number, o: object = {}) => { d.rect(x, y, w, 18).lineWidth(0.6).strokeColor("#6b7683").stroke(); d.formText(name, x, y, w, 18, { fontSize: 10, ...o } as never); };
export const permit = () => draw((d) => {
  d.initForm(); h(d, 22, "Building permit application"); p(d, `${town}, Building Department. Fill in every part. Bring or mail it to 14 Mill Street with the fee.`);
  h(d, 15, "Who is applying"); let y = d.y;
  for (const [t, n] of [["Name of applicant", "f1"], ["Mailing address", "f2"], ["Telephone", "f3"], ["Email", "f4"]]) { d.text(t, 60, y + 4, { lineBreak: false }); box(d, n, 190, y, 340); y += 28; } d.x = 60; d.y = y;
  h(d, 15, "The work"); y = d.y; d.text("Street address of the work", 60, y + 4, { lineBreak: false }); box(d, "f5", 220, y, 310); y += 28; d.text("Estimated cost", 60, y + 4, { lineBreak: false }); box(d, "f6", 220, y, 120); y += 32;
  d.text("Kind of work", 60, y, { lineBreak: false }); y += 18; for (const [i, t] of ["New building", "Addition", "Roof or siding", "Demolition"].entries()) { d.rect(60, y, 12, 12).lineWidth(0.6).strokeColor("#6b7683").stroke(); d.formCheckbox(`c${i}`, 60, y, 12, 12); d.text(t, 80, y, { lineBreak: false }); y += 20; } d.x = 60; d.y = y + 4;
  h(d, 15, "What to bring"); bullets(d, ["Two copies of the plan, with sizes", "Proof that you own the land, or the owner's written consent", "The fee: $40, or $8 for each $1,000 of work, whichever is more"]);
  y = d.y + 6; d.text("Signature", 60, y + 4, { lineBreak: false }); box(d, "f7", 130, y, 220); d.text("Date", 370, y + 4, { lineBreak: false }); box(d, "f8", 405, y, 125);
}, { made: "2025-03-14", title: "Microsoft Word - permit v3 FINAL.docx" });

export const guide = () => draw((d) => {
  // A page-layout program saves things in the order they were placed, not the order they are read.
  d.fontSize(9).text(`${town}. Transfer Station, 200 Quarry Road. 555-0118.`, 60, 536, { width: 492, lineBreak: false });
  d.font("b").fontSize(15).text("Not in the bin", 316, 300, { width: 236 }); d.font("r").fontSize(11).y += 6; const right = d.y; d.y = right; bullets(d, ["Plastic bags. Take them back to the store.", "Garden hoses, ropes and cables", "Food, and paper with food on it", "Batteries. Hand them in at the office."], 316, 236);
  d.font("b").fontSize(15).text("When we collect", 316, d.y + 6, { width: 236 }); d.font("r").fontSize(11).text("Put the bin at the curb by 7 am. In a week with a holiday, collection is one day later.", 316, d.y + 6, { width: 236, lineGap: 2 });
  const c = createCanvas(720, 300), g = c.getContext("2d"); g.fillStyle = "#cfe3ee"; g.fillRect(0, 0, 720, 300); g.fillStyle = "#7c8f63"; g.fillRect(0, 240, 720, 60);
  for (const [x, col, lid] of [[130, "#1f5fa8", "#17467c"], [310, "#2f7d3b", "#225c2b"], [490, "#555d66", "#3b4148"]] as const) { g.fillStyle = col; g.beginPath(); g.moveTo(x, 90); g.lineTo(x + 110, 90); g.lineTo(x + 98, 262); g.lineTo(x + 12, 262); g.fill(); g.fillStyle = lid; g.fillRect(x - 8, 74, 126, 20); g.fillStyle = "#fff"; g.fillRect(x + 32, 140, 46, 46); }
  d.image(c.toBuffer("image/png"), 60, 128, { width: 492, height: 150 });
  d.font("b").fontSize(24).text("What goes in the recycling bin", 60, 60); d.font("r").fontSize(11).text("One blue bin for each home. Rinse things first and leave the lids on.", 60, 98);
  d.font("b").fontSize(15).text("Yes, please", 60, 300, { width: 236 }); d.font("r").fontSize(11).y += 6; bullets(d, ["Paper, mail and flat cardboard", "Glass bottles and jars", "Cans, and clean foil", "Bottles, tubs and jugs marked 1, 2 or 5"], 60, 236);
  d.font("b").fontSize(15).text("Too big for the bin?", 60, d.y + 6, { width: 236 }); d.font("r").fontSize(11).text("Bring it to the Transfer Station on a Saturday. Residents pay nothing for the first two loads each year.", 60, d.y + 6, { width: 236, lineGap: 2 });
}, { made: "2026-02-10", title: "recycling_2col_v7", size: [612, 612] });

export const budget = () => draw((d) => {
  h(d, 22, "Budget summary for 2027"); p(d, `${town}. Proposed by the Select Board on November 24, 2026. The hearing is on January 19, 2027.`);
  h(d, 15, "Spending by department"); table(d, [212, 95, 95, 90], [["Department", "2026", "2027", "Change"], ["Highway", "$1,184,000", "$1,231,000", "4.0%"], ["Police", "$962,000", "$981,000", "2.0%"], ["Library", "$214,000", "$232,400", "8.6%"], ["Town Hall", "$438,000", "$447,000", "2.1%"], ["Parks", "$96,000", "$99,000", "3.1%"], ["Total", "$2,894,000", "$2,990,400", "3.3%"]]);
  h(d, 15, "Where the money comes from"); table(d, [212, 95, 95], [["Source", "2026", "2027"], ["Property tax", "$2,310,000", "$2,382,000"], ["State aid", "$402,000", "$410,000"], ["Fees and permits", "$182,000", "$198,400"], ["Total", "$2,894,000", "$2,990,400"]]);
  h(d, 15, "What changed"); bullets(d, ["The library roof takes $18,400 from the building fund.", "Road salt costs more, and we plan to buy 40 tons less.", "Permit fees went up for the first time since 2018."]);
  p(d, "Questions go to the Finance Office, 555-0131.");
}, { made: "2026-11-25" });

export const dog = () => draw((d) => {
  d.initForm(); h(d, 22, "Dog license form"); p(d, "Every dog six months or older needs a license by April 30. Bring the rabies certificate."); let y = d.y + 4;
  for (const [t, n] of [["Owner's name", "d1"], ["Address", "d2"], ["Dog's name", "d3"], ["Breed", "d4"]]) { d.text(t, 60, y + 4, { lineBreak: false }); box(d, n, 170, y, 360); y += 28; }
  box(d, "d5", 60, y + 70, 200); d.x = 60; d.y = y + 110; h(d, 15, "Fees"); table(d, [250, 100], [["Dog", "Fee"], ["Spayed or neutered", "$9.00"], ["Not spayed or neutered", "$15.00"], ["Service dog", "No fee"]]);
}, { made: "2024-01-08", title: "Dog license form" });

/** One page as a photocopier saves it: a picture and nothing else. */
export async function scan(title = "Water main work on Falls Road", body = ["The town will replace the water main on Falls Road", "between Mill Street and the bridge.", "Work starts on Monday, March 9 and takes about", "three weeks. Water will be off from 9 am to 3 pm", "on the first two days.", "Keep some water in the refrigerator before then.", "Call the Water Department at 555-0127."]): Promise<Uint8Array> {
  const { GlobalFonts } = await import("@napi-rs/canvas"); GlobalFonts.registerFromPath(face(400), "Scan"); GlobalFonts.registerFromPath(face(700), "ScanBold");
  const c = createCanvas(1275, 1650), g = c.getContext("2d"); g.fillStyle = "#f7f6f2"; g.fillRect(0, 0, 1275, 1650); g.translate(640, 800); g.rotate(-0.004); g.translate(-640, -800); g.fillStyle = "#22211f";
  g.font = "54px ScanBold"; g.fillText(title, 130, 210); g.font = "31px Scan"; g.fillText("Notice from the Town of Fennick Falls", 130, 290); body.forEach((t, i) => g.fillText(t, 130, 400 + i * 58)); g.fillStyle = "rgba(40,40,40,.25)"; for (let i = 0; i < 90; i++) g.fillRect((i * 7919) % 1275, (i * 6007) % 1650, 2, 2);
  return draw((d) => { d.image(c.toBuffer("image/jpeg", 82), 0, 0, { width: 612, height: 792 }); }, { made: "2026-02-20", title: "SKM_C25826022011150" });
}
export const minutes = () => draw((d) => {
  h(d, 18, "Planning Board minutes"); p(d, "Town of Fennick Falls, March 11, 2014. Present: R. Alcott (chair), T. Imani, J. Pell. Absent: none.");
  h(d, 13, "Subdivision on Quarry Road"); p(d, "The board heard from the owner's surveyor about four lots on Quarry Road. T. Imani asked how water would leave the road in spring. The surveyor will come back with a drainage plan."); h(d, 13, "Sign rules"); p(d, "The board read the draft sign rules and changed the size limit for wall signs from 24 to 32 square feet. J. Pell moved to send the draft to the Select Board. All voted yes."); p(d, "The meeting ended at 8:15 pm.");
}, { made: "2014-03-13", plain: true, title: "Planning Board minutes, March 11, 2014" });
export const plan2009 = () => draw((d) => {
  h(d, 24, "Master plan 2009"); p(d, "Adopted by the Planning Board of the Town of Fennick Falls on October 6, 2009. Replaced by the plan of 2021."); h(d, 15, "Goals"); numbered(d, ["Keep the village center a place where people can walk", "Protect the river bank", "Find land for a second well"]);
  d.addPage(); h(d, 15, "Land use"); table(d, [220, 100], [["Use", "Acres"], ["Forest", "9,410"], ["Farms", "2,130"], ["Homes", "1,480"], ["Shops and industry", "212"]]); p(d, "The figures come from the town's tax maps of 2008.");
}, { made: "2009-10-07", plain: true });
export const newsletter = () => draw((d) => {
  const doc = d.struct("Document"); d.addStructure(doc); const add = (tag: string, run: () => void) => doc.add(d.struct(tag, {}, run));
  add("H1", () => h(d, 22, "Town news, summer 2019")); add("P", () => p(d, "The pool opens on June 22. Lessons are full, but there is a waiting list at the desk.")); add("H2", () => h(d, 15, "Summer reading at the library")); add("P", () => p(d, "Read ten books by August 24 and choose one to keep. Story hour is on Wednesdays at 10 am.")); add("H2", () => h(d, 15, "Road work")); add("P", () => p(d, "Paving on Falls Road starts on July 8. Expect one lane between 7 am and 4 pm.")); doc.end();
}, { made: "2019-06-10", tagged: true, title: "Town news, summer 2019" });
export const aviso = () => draw((d) => {
  h(d, 22, "Aviso sobre el agua"); p(d, "El pueblo va a cambiar la tubería de agua en Falls Road. El trabajo empieza el lunes 9 de marzo y dura tres semanas."); h(d, 15, "Qué hacer antes"); bullets(d, ["Guarde agua para beber en el refrigerador.", "No use la lavadora entre las 9 y las 3.", "Abra la llave fría por dos minutos cuando el agua regrese."]); p(d, "Si tiene preguntas, llame al 555-0127. Hay una persona que habla español para ayudar a los vecinos.");
}, { made: "2026-02-21" });

/** File name, how to draw it, and how many times the sample report says it was opened. */
export const papers = [
  ["building-permit-application.pdf", permit, 1284], ["recycling-guide.pdf", guide, 967], ["select-board-agenda-2026-12-08.pdf", agenda, 641], ["dog-license-form.pdf", dog, 402], ["water-main-notice.pdf", () => scan(), 233], ["aviso-agua-falls-road.pdf", aviso, 96], ["budget-summary-2027.pdf", budget, 88], ["planning-board-minutes-2014-03-11.pdf", minutes, 11], ["master-plan-2009.pdf", plan2009, 6], ["town-news-summer-2019.pdf", newsletter, 0],
] as const;
