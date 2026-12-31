"use client";
import { useEffect, useRef, useState } from "react";
import scene from "./scene.json";

const page = `${scene.width} / ${scene.height}`;
/** One page read two ways: as the file was saved, and after its tags were written. Both come from the real engine. */
export function Reader() {
  const [fixed, setFixed] = useState(false), [at, setAt] = useState(0), [aloud, setAloud] = useState(false), [voice, setVoice] = useState<SpeechSynthesisVoice | null>(null), on = useRef(false), list = fixed ? scene.read : scene.raw, s = list[at], b = s.box;
  useEffect(() => { const y = window.speechSynthesis; if (!y) return; const find = () => setVoice(y.getVoices().find((v) => v.localService && v.lang.startsWith("en")) ?? null); find(); y.addEventListener("voiceschanged", find); return () => { y.removeEventListener("voiceschanged", find); on.current = false; y.cancel(); }; }, []);
  const stop = () => { on.current = false; setAloud(false); window.speechSynthesis?.cancel(); };
  const play = (n: number, which: typeof scene.raw) => { if (!voice || n >= which.length || !on.current) { stop(); return; } setAt(n); const u = new SpeechSynthesisUtterance(which[n].say.replace("•", "")); u.voice = voice; u.onend = () => { if (on.current) play(n + 1, which); }; u.onerror = stop; window.speechSynthesis.speak(u); };
  const turn = (f: boolean) => { stop(); setFixed(f); setAt(0); };
  return (
    <div className="reader">
      <fieldset className="switch"><legend className="hidden">Which file</legend><label><input type="radio" name="which" checked={!fixed} onChange={() => turn(false)} /><span>As it was saved</span></label><label><input type="radio" name="which" checked={fixed} onChange={() => turn(true)} /><span>With tags</span></label></fieldset>
      <div className="reader-page" style={{ aspectRatio: page }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/guide.webp" alt="A town's one-page recycling guide in two columns, with a picture of three bins" width={935} height={935} fetchPriority="high" />
        <span className="cursor" style={{ left: `${(b[0] / scene.width) * 100 - 1}%`, top: `${(b[1] / scene.height) * 100 - 0.5}%`, width: `${((b[2] - b[0]) / scene.width) * 100 + 2}%`, height: `${((b[3] - b[1]) / scene.height) * 100 + 1}%` }} />
      </div>
      <div className="saying"><p aria-live="polite"><span>{at + 1} of {list.length}</span> {s.say.replace("•", "")}</p>
        <div className="row"><button type="button" disabled={at === 0} onClick={() => { stop(); setAt(at - 1); }}>Back</button><button type="button" className="main" disabled={at === list.length - 1} onClick={() => { stop(); setAt(at + 1); }}>Next</button>{voice && <button type="button" onClick={() => { if (aloud) stop(); else { on.current = true; setAloud(true); play(at, list); } }}>{aloud ? "Stop" : "Read aloud"}</button>}</div></div>
    </div>
  );
}
