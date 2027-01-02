/** Made-up pages with words side by side: real tables that have no lines, and columns of text whose lines are level. */
import { draw } from "./papers";

type Row = (string | null)[];
export type Side = { name: string; cols: Row[]; x?: number[]; bold?: "top" | "left"; big?: boolean; /** Extra space before these rows. */ gap?: number[]; line?: number[]; size?: number; leading?: number };
/** Draws the rows at the same height in every column, under a title and a line of text. */
export const side = (s: Side) => draw((d) => {
  const size = s.size ?? 11, xs = s.x ?? [60, 320]; d.font("b").fontSize(22).text("Notice from the town", 60, 60); d.font("r").fontSize(11).text("This page was made up for a test, and the town on it does not exist anywhere at all.", 60, 100, { width: 492 });
  let y = 150; s.cols.forEach((r, i) => {
    if (s.gap?.includes(i)) y += size * 0.8; if (s.line?.includes(i)) d.moveTo(60, y - 2).lineTo(540, y - 2).lineWidth(0.5).stroke();
    r.forEach((t, k) => { if (t) d.font((s.bold === "top" && i === 0) || (s.bold === "left" && k === 0) ? "b" : "r").fontSize(s.big && i === 0 ? 15 : size).text(t, xs[k], y, { lineBreak: false }); }); y += size * (s.leading ?? 1.45) + (s.big && i === 0 ? 6 : 0);
  });
  d.font("r").fontSize(11).text("Questions go to the office at Town Hall, which is open to everyone on weekdays.", 60, y + 30, { width: 492 });
});
const zip = (a: string[], b: string[]): Row[] => Array.from({ length: Math.max(a.length, b.length) }, (_, i) => [a[i] ?? null, b[i] ?? null]);

const dogs = ["Dogs may run", "free on the big lawn", "until ten in the", "morning. After that", "they stay on a lead.", "Please bring a bag", "and use the bins", "by the gate."], coal = ["Hot charcoal goes", "in the metal drum", "near the tables, and", "never in a bin.", "Put the fire out", "with water before", "you leave the", "table."];
/** Read down one column, then the other. */
export const columns: Side[] = [
  { name: "sentences cut into short lines", cols: zip(dogs, coal) },
  { name: "the same under two bold headings", cols: [["On the lawn", "At the tables"], ...zip(dogs, coal)], bold: "top" },
  { name: "the same under two larger headings", cols: [["On the lawn", "At the tables"], ...zip(dogs, coal)], bold: "top", big: true },
  { name: "one sentence on each side", cols: zip(dogs.slice(0, 4), coal.slice(0, 4)) },
  { name: "one side longer than the other", cols: zip([...dogs, "Swimming is not", "allowed in the pond."], coal) },
  { name: "three columns", x: [60, 230, 400], cols: zip(dogs, coal).map((r, i) => [...r, ["The gates close", "at dusk. If your car", "is still inside,", "call the number", "on the sign and", "somebody will come", "to let you out of", "the car park."][i]]) },
  { name: "paragraphs that start at other heights", cols: zip(dogs, coal), gap: [5] },
  { name: "sentences with times in them", cols: zip(["The hall opens at", "8 on weekdays and", "at 9 on Saturday.", "From May 1 the", "side door is open", "until 6 as well."], ["Bring a card with", "your name and the", "4 numbers on the", "back. Cards cost", "$3 for everyone", "over 12 years old."]) },
  { name: "larger headings over two lists", cols: [["Please bring", "Leave at home"], ["A water bottle", "Glass of any kind"], ["Garden gloves", "Radios"], ["A warm coat", "Pets"], ["Your lunch", "Drones"]], bold: "top", big: true },
];
/** These stay tables. */
export const tables: Side[] = [
  { name: "fees", cols: [["Permit", "Fee"], ["Fence", "$20"], ["Shed", "$35"], ["Deck", "$60"], ["Pool", "$85"]], bold: "top" },
  { name: "fees, nothing bold", cols: [["Fence", "$20"], ["Shed", "$35"], ["Deck", "$60"], ["Pool", "$85"], ["Garage", "$120"]] },
  { name: "opening hours", cols: [["Monday", "9 am to 5 pm"], ["Tuesday", "9 am to 5 pm"], ["Wednesday", "noon to 8 pm"], ["Thursday", "9 am to 5 pm"], ["Friday", "9 am to 1 pm"]] },
  { name: "telephone list", cols: [["Town Clerk", "555-0111"], ["Highway garage", "555-0112"], ["Library desk", "555-0113"], ["Fire chief, office", "555-0114"]] },
  { name: "labels under a bold heading row", cols: [["Day", "What we collect"], ["Monday", "Paper"], ["Tuesday", "Glass"], ["Wednesday", "Garden waste"], ["Thursday", "Food scraps"]], bold: "top" },
  { name: "bold labels on the left", cols: [["Chair", "Rosa Alcott"], ["Clerk", "Tariq Imani"], ["Treasurer", "June Pell"], ["Member", "Omar Reyes"]], bold: "left" },
  { name: "three columns of labels", x: [60, 230, 400], cols: [["Class", "Day", "Room"], ["Clay", "Monday", "Studio"], ["Chess", "Tuesday", "Library"], ["Choir", "Friday", "Main hall"]], bold: "top" },
  { name: "three columns with numbers", x: [60, 230, 400], cols: [["Group", "Day", "Price"], ["Beginners", "Monday", "$12"], ["Children", "Tuesday", "$8"], ["Adults", "Friday", "$15"]] },
  { name: "a label that wraps", cols: [["Service", "Price"], ["Copy of a birth or", null], ["marriage record", "$15"], ["Dog license", "$9"], ["Fishing license for", null], ["a whole year", "$25"], ["Parking permit", "$40"]], bold: "top" },
  { name: "lower case values", cols: [["swimming pool", "closed"], ["tennis courts", "open"], ["skate park", "open"], ["boat ramp", "closed"]], line: [1, 2, 3] },
  { name: "answers that wrap beside their labels", cols: [["Old books", "Leave them in the box"], [null, "by the front door."], ["Batteries", "Hand them in at the"], [null, "office."], ["Paint", "Bring it to the barn"], [null, "on the first Saturday."], ["Tires", "Ask at the garage."]], gap: [2, 4, 6] },
  { name: "both sides wrap, row by row", cols: [["If this happens", "Do this"], ["The water looks", "Run the cold tap"], ["brown or cloudy", "for five minutes"], ["The pressure is", "Ask the neighbors,"], ["very low", "then call us"], ["A pipe breaks", "Shut the valve"], ["in the cellar", "and call at once"]], bold: "top", gap: [1, 3, 5] },
];
/** Nobody can tell from the page alone. */
export const unclear: Side[] = [
  { name: "short labels and nothing else to go by", cols: [["Oak Lane", "Mill Street"], ["Birch Road", "Station Road"], ["Elm Close", "Harbor View"], ["Ash Court", "Church Hill"], ["Pine Walk", "Market Square"]] },
  { name: "names side by side", cols: [["Highway", "Ann Reed"], ["Library", "Sam Ortiz"], ["Parks", "Lena Novak"], ["Town Hall", "Ben Hughes"]] },
];
