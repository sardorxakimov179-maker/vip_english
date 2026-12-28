"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import { buzz, useData, useRun, useShell } from "./ui";

interface Word { word: string; uz: string; example: string }
interface Data { all: Word[]; today: string[]; learned: number; best: number }
const shuffle = <T,>(a: T[]) => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
const optionsFor = (w: Word, all: Word[], n: number) => shuffle([w, ...shuffle(all.filter((x) => x.word !== w.word)).slice(0, n - 1)]).map((x) => x.uz);

export function Words({ mode }: { mode: "learn" | "sprint" }) {
  const { data, fallback, reload } = useData<Data>("words");
  const [round, setRound] = useState(0);
  const again = async () => { await reload(); setRound((r) => r + 1); };
  if (!data) return fallback;
  return mode === "sprint" ? <Sprint key={round} d={data} /> : <Learn key={round} d={data} again={again} />;
}

function Learn({ d, again }: { d: Data; again(): Promise<void> }) {
  const { back } = useShell();
  const [list] = useState(() => d.today.map((w) => d.all.find((x) => x.word === w)!).map((w) => ({ ...w, options: optionsFor(w, d.all, 4) })));
  const [i, setI] = useState(0), [picked, setPicked] = useState<string>();
  const [results, setResults] = useState<{ word: string; ok: boolean }[]>([]);
  const [saved, setSaved] = useState(false);
  const [busy, run] = useRun();
  const started = useRef(0);
  useEffect(() => { started.current = Date.now(); }, []);
  const save = (r: typeof results) => run(async () => { await api("wordsDone", { results: r, seconds: (Date.now() - started.current) / 1000 }); setSaved(true); });
  if (!list.length) return <><h1>Bugungi so&apos;zlar tugadi</h1><p>Takrorlash vaqti kelgan so&apos;z yo&apos;q. Ertaga yana kiring.</p><button className="btn full" onClick={back}>Tayyor</button></>;
  if (i >= list.length) {
    const wrong = list.filter((w) => results.some((r) => r.word === w.word && !r.ok));
    return <>
      <section className="hero"><div><span className="mute">To&apos;g&apos;ri topildi</span><p className="band num">{list.length - wrong.length}/{list.length}</p></div></section>
      {!saved && <div className="note warn stack" role="status"><p>{busy ? "Saqlanmoqda…" : "Natija saqlanmadi."}</p>{!busy && <button className="btn" onClick={() => save(results)}>Qayta saqlash</button>}</div>}
      {wrong.length > 0 && <section className="stack"><h2>Ertaga qaytadigan so&apos;zlar</h2><div className="list">{wrong.map((w) => <div key={w.word} className="item"><div className="tight"><h3 lang="en">{w.word}</h3><span className="small mute">{w.uz}</span></div></div>)}</div></section>}
      <div className="stack"><button className="btn full" onClick={back}>Tayyor</button><button className="btn plain full" disabled={!saved || busy} onClick={() => run(again)}>Yana 10 ta so&apos;z</button></div>
    </>;
  }
  const w = list[i];
  const pick = (o: string) => { if (picked) return; setPicked(o); buzz(o === w.uz ? "success" : "error"); };
  const next = () => {
    const r = [...results, { word: w.word, ok: picked === w.uz }];
    setResults(r); setPicked(undefined); setI(i + 1);
    if (i + 1 === list.length) void save(r);
  };
  return <>
    <div className="tight" style={{ gap: 8 }}><div className="row between"><span className="small mute num">{i + 1}/{list.length}</span><span className="small mute">Yodlangan: {d.learned}</span></div>
      <div className="meter"><i style={{ width: `${(i / list.length) * 100}%`, background: "var(--main)" }} /></div></div>
    <h1 lang="en" style={{ fontSize: 34 }}>{w.word}</h1>
    <div className="stack" role="group" aria-label="Tarjimasini tanlang">{w.options.map((o) =>
      <button key={o} className={`opt card${picked ? (o === w.uz ? " right" : o === picked ? " wrong" : "") : ""}`} disabled={!!picked} onClick={() => pick(o)}>{o}</button>)}</div>
    {picked && <div className="stack" role="status"><p>{picked === w.uz ? "To'g'ri." : `Xato. To'g'ri javob: ${w.uz}.`} <span lang="en" className="mute">{w.example}</span></p><button className="btn full" onClick={next}>Keyingisi</button></div>}
  </>;
}

function Sprint({ d }: { d: Data }) {
  const { back } = useShell();
  const [phase, setPhase] = useState<"ready" | "play" | "end">("ready");
  const [left, setLeft] = useState(60), [score, setScore] = useState(0), [best, setBest] = useState(d.best);
  const [card, setCard] = useState<{ w: Word; options: string[] }>();
  const [flash, setFlash] = useState("");
  const deck = useRef<Word[]>([]), points = useRef(0);
  const [, run] = useRun();
  const deal = () => { if (!deck.current.length) deck.current = shuffle(d.all); const w = deck.current.pop()!; setCard({ w, options: optionsFor(w, d.all, 2) }); };
  useEffect(() => {
    if (phase !== "play") return;
    const end = Date.now() + 60000;
    const t = setInterval(() => { const l = Math.max(0, Math.ceil((end - Date.now()) / 1000)); setLeft(l); if (!l) { clearInterval(t); setPhase("end"); void run(async () => setBest((await api("sprint", { score: points.current })).best)); } }, 200);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);
  const start = () => { points.current = 0; setScore(0); setLeft(60); setFlash(""); deal(); setPhase("play"); };
  const pick = (o: string) => { const ok = o === card!.w.uz; points.current = Math.max(0, points.current + (ok ? 1 : -1)); setScore(points.current); setFlash(ok ? "To'g'ri" : `${card!.w.word}: ${card!.w.uz}`); buzz(ok ? "success" : "error"); deal(); };
  if (phase !== "play") return <>
    <section className="hero"><div>{phase === "end" ? <><span className="mute">Natijangiz</span><p className="band num">{score}</p></> : <><h2>60 soniya</h2><p className="mute">To&apos;g&apos;ri javob 1 ball beradi, xato 1 ball oladi.</p></>}</div>
      <p className="mute">Eng yaxshi natija: <b className="num">{Math.max(best, phase === "end" ? score : 0)}</b></p><button className="btn full" onClick={start}>{phase === "end" ? "Yana o'ynash" : "Boshlash"}</button></section>
    <button className="btn plain full" onClick={back}>Chiqish</button></>;
  return <>
    <div className="row between"><span className="tag num" role="timer">{left} soniya</span><span className="tag num">Ball: {score}</span></div>
    <h1 lang="en" style={{ fontSize: 34 }}>{card!.w.word}</h1>
    <div className="stack">{card!.options.map((o) => <button key={o} className="opt card" style={{ minHeight: 64 }} onClick={() => pick(o)}>{o}</button>)}</div>
    <p className="small mute" role="status">{flash}</p>
  </>;
}
