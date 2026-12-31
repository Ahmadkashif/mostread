"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { exceptions, type Exception } from "@/engine/rule";
import { send } from "./send";

type Pile = "fix" | "exception" | "down";
export function PileForm({ id, pile, exception, note: first }: { id: string; pile: Pile | null; exception: Exception | null; note: string }) {
  const router = useRouter(), [pick, setPick] = useState<Pile>(pile ?? "fix"), [ex, setEx] = useState<Exception>(exception ?? "preexisting"), [yes, setYes] = useState<boolean[]>([]), [note, setNote] = useState(first), [bad, setBad] = useState(""), [say, setSay] = useState(""), [busy, setBusy] = useState(false), e = exceptions[ex];
  return (
    <form className="pile" onSubmit={async (ev) => { ev.preventDefault(); setBusy(true); setBad(""); setSay(""); try { await send(`/api/papers/${id}/pile`, pick === "exception" ? { pile: pick, exception: ex, yes: e.ask.map((_, i) => !!yes[i]), note } : pick === "down" ? { pile: pick, note } : { pile: pick }); setSay("Saved with your name."); router.refresh(); } catch (x) { setBad((x as Error).message); } finally { setBusy(false); } }}>
      <fieldset><legend>What will you do with it?</legend>{([["fix", "Fix it"], ["exception", "An exception in the rule applies"], ["down", "Take it off the website"]] as const).map(([k, t]) => <label key={k}><input type="radio" name="pile" checked={pick === k} onChange={() => { setPick(k); setSay(""); }} /> {t}</label>)}</fieldset>
      {pick === "exception" && <><p data-part="field"><label htmlFor="ex">Which one?</label><select id="ex" value={ex} onChange={(x) => { setEx(x.target.value as Exception); setYes([]); }}>{Object.entries(exceptions).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}</select></p><blockquote tabIndex={0} role="region" aria-label="The rule's own words"><p>{e.words}</p><footer>28 CFR {e.section}</footer></blockquote><fieldset><legend>All of this has to be true</legend>{e.ask.map((q, i) => <label key={`${ex}${i}`}><input type="checkbox" checked={!!yes[i]} onChange={(x) => { const n = [...yes]; n[i] = x.target.checked; setYes(n); }} /> {q}</label>)}</fieldset></>}
      {pick !== "fix" && <p data-part="field"><label htmlFor="pile-note">{pick === "exception" ? "Why does it fit?" : "Why? (optional)"}</label><textarea id="pile-note" rows={2} maxLength={500} value={note} onChange={(x) => setNote(x.target.value)} /></p>}
      {pick === "exception" && <p><small>If someone asks for this document in a form they can use, you still have to help them. The exception doesn&apos;t change that.</small></p>}
      <button type="submit" disabled={busy}>Save the decision</button><p role="status">{say}</p><p role="alert">{bad}</p>
    </form>
  );
}
export function PlaceForm({ body, contact, bodies }: { body: string; contact: string; bodies: [string, string][] }) {
  const router = useRouter(), [say, setSay] = useState(""), [bad, setBad] = useState("");
  return <form onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); setBad(""); setSay(""); try { await send("/api/place", { body: f.get("body"), contact: f.get("contact") }, "PATCH"); setSay("Saved."); router.refresh(); } catch (x) { setBad((x as Error).message); } }}><p data-part="field"><label htmlFor="body">Size</label><select id="body" name="body" defaultValue={body}>{bodies.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></p><p data-part="field"><label htmlFor="write-to">Who should people write to about a document they can&apos;t use?</label><input id="write-to" name="contact" defaultValue={contact} maxLength={200} aria-describedby="who-hint" /><small id="who-hint">Shown on the log and on pages you share.</small></p><button type="submit">Save</button><p role="status">{say}</p><p role="alert">{bad}</p></form>;
}
