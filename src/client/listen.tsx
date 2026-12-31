"use client";
import { useEffect, useRef, useState } from "react";
import type { Said } from "@/engine/read";

/** The finished file as a screen reader gives it: in words, and aloud with a voice that is on this device. */
export function Listen({ said, lang, build, open, canWrite, pages }: { said: Said[]; lang: string; build: () => Promise<void>; open: (page: number) => void; canWrite: boolean; pages: number }) {
  const [at, setAt] = useState(-1), [voice, setVoice] = useState<SpeechSynthesisVoice | null | undefined>(undefined), [bad, setBad] = useState(""), [busy, setBusy] = useState(false), stop = useRef(true), list = useRef<HTMLOListElement>(null);
  useEffect(() => { if (said.length || busy || bad || !canWrite) return; setBusy(true); build().catch((e: Error) => setBad(e.message)).finally(() => setBusy(false)); }, [said, busy, bad, canWrite, build]);
  // Some voices send the text to a company to be spoken. Only voices on this device are used.
  useEffect(() => { const s = window.speechSynthesis; if (!s) { setVoice(null); return; } const find = () => { const near = s.getVoices().filter((v) => v.localService); setVoice(near.find((v) => v.lang.replace("_", "-").slice(0, 2) === lang.slice(0, 2)) ?? null); }; find(); s.addEventListener("voiceschanged", find); return () => { s.removeEventListener("voiceschanged", find); stop.current = true; s.cancel(); }; }, [lang]);
  const play = (i: number) => { if (!voice) return; const s = window.speechSynthesis; s.cancel(); stop.current = false; const next = (n: number) => { if (stop.current || n >= said.length) { setAt(-1); stop.current = true; return; } setAt(n); list.current?.children[n]?.scrollIntoView({ block: "nearest" }); const u = new SpeechSynthesisUtterance(said[n].say); u.voice = voice; u.lang = voice.lang; u.onend = () => next(n + 1); u.onerror = () => { stop.current = true; setAt(-1); }; s.speak(u); }; next(i); };
  const quit = () => { stop.current = true; window.speechSynthesis.cancel(); setAt(-1); };
  if (!said.length) return <div className="listen"><p role="status">{busy ? "Making the fixed file and reading it back" : ""}</p><p role="alert">{bad}</p>{bad && <button type="button" onClick={() => setBad("")}>Try again</button>}{!busy && !bad && !canWrite && <p>The file has not been made yet.</p>}</div>;
  return (
    <div className="listen">
      <header><h2>What a person hears</h2><p>This comes from the finished file itself. Screen readers word things a little differently. Read it through once: does the order make sense, and is anything missing?</p>
        <p className="row">{voice ? at < 0 ? <button type="button" className="main" onClick={() => play(0)}>Read aloud</button> : <button type="button" className="main" onClick={quit}>Stop</button> : voice === null ? <small>This device has no voice of its own for this language, so read the words below.</small> : null}</p></header>
      <ol ref={list}>{said.map((s, i) => <li key={i} data-kind={s.kind} data-level={s.level} aria-current={i === at || undefined}><span>{s.say}</span>{pages > 1 && (i === 0 || said[i - 1].page !== s.page) && <button type="button" className="quiet" onClick={() => open(s.page)}>Page {s.page + 1}</button>}</li>)}</ol>
    </div>
  );
}
