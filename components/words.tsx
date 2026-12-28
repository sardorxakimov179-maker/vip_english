"use client";
import { Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import type { Cefr } from "@/lib/levels";
import type { Word } from "@/lib/words";
import { Item, LevelChips, buzz, useData, useRun, useShell } from "./ui";

interface Data {
  level: Cefr; best: number; learned: number; all: Word[];
  session: (Word & { box: number | null })[];
  units: { id: string; title: string; count: number; seen: number; learned: number }[];
}
const shuffle = <T,>(a: T[]) => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
const optionsFor = (w: Word, all: Word[], n: number) => shuffle([w.uz, ...shuffle([...new Set(all.map((x) => x.uz))].filter((x) => x !== w.uz)).slice(0, n - 1)]);
const same = (a: string, b: string) => a.trim().toLowerCase().replace(/[’`]/g, "'") === b.toLowerCase().replace(/[’`]/g, "'");

export function Units() {
  const { go } = useShell();
  const [level, setLevel] = useState<Cefr>();
  const { data, fallback } = useData<Data>("words", level ? { level } : {});
  return <>
    <div className="tight"><h1>So&apos;zlar</h1><p className="mute">Unitni tartib bilan o&apos;rganing. Xato qilingan so&apos;zlar ertasiga qaytadi.</p></div>
    <LevelChips value={level ?? data?.level} onChange={setLevel} />
    {!data ? fallback : data.units.length ? <div className="list">{data.units.map((u, i) =>
      <Item key={u.id} title={`${i + 1}-unit. ${u.title}`} sub={u.seen ? `${u.count} ta so'z, ${u.seen} tasi boshlangan, ${u.learned} tasi yodlangan` : `${u.count} ta so'z`}
        right={u.learned === u.count ? <span className="tag good"><Check size={14} aria-hidden />Yodlandi</span> : null}
        onClick={() => go({ name: "words", mode: "learn", unit: u.id })} />)}</div> : <p className="card mute">Bu darajada hali unit yo&apos;q.</p>}
  </>;
}

export function Words({ mode, unit }: { mode: "learn" | "sprint"; unit?: string }) {
  const { data, fallback, reload } = useData<Data>("words", unit ? { unit } : {});
  const [round, setRound] = useState(0);
  const again = async () => { await reload(); setRound((r) => r + 1); };
  if (!data) return fallback;
  return mode === "sprint" ? <Sprint key={round} d={data} /> : <Learn key={round} d={data} again={again} />;
}

function Learn({ d, again }: { d: Data; again(): Promise<void> }) {
  const { back } = useShell();
  // Yangi so'z avval ko'rsatiladi, tanish so'z tanlanadi, yaxshi tanish so'z esa yozib topiladi
  const [list] = useState(() => d.session.map((w) => ({ ...w, options: optionsFor(w, d.all, 4), type: (w.box ?? 0) >= 2 })));
  const [intro, setIntro] = useState(() => d.session.some((w) => w.box === null));
  const [i, setI] = useState(0), [picked, setPicked] = useState<string>(), [typed, setTyped] = useState("");
  const [results, setResults] = useState<{ word: string; ok: boolean }[]>([]);
  const [saved, setSaved] = useState(false);
  const [busy, run] = useRun();
  const started = useRef(0);
  useEffect(() => { started.current = Date.now(); }, []);
  const save = (r: typeof results) => run(async () => { await api("wordsDone", { results: r, seconds: (Date.now() - started.current) / 1000 }); setSaved(true); });
  if (!list.length) return <><h1>Bugungi so&apos;zlar tugadi</h1><p>Takrorlash vaqti kelgan so&apos;z yo&apos;q. Ertaga yana kiring yoki boshqa darajadagi unitni oching.</p><button className="btn full" onClick={back}>Tayyor</button></>;
  if (intro) return <>
    <div className="tight"><h1>Yangi so&apos;zlar</h1><p className="mute">Avval o&apos;qib chiqing, keyin o&apos;zingizni sinaysiz.</p></div>
    <div className="list">{list.filter((w) => w.box === null).map((w) => <div key={w.word} className="item"><div className="tight"><h3><span lang="en">{w.word}</span> <span className="mute" style={{ fontWeight: 400 }}>{w.uz}</span></h3>{w.example && <span className="small mute" lang="en">{w.example}</span>}</div></div>)}</div>
    <button className="btn full" onClick={() => setIntro(false)}>Mashqni boshlash</button></>;
  if (i >= list.length) {
    const wrong = list.filter((w) => results.some((r) => r.word === w.word && !r.ok));
    return <>
      <section className="hero"><div><span className="mute">To&apos;g&apos;ri topildi</span><p className="band num">{list.length - wrong.length}/{list.length}</p></div></section>
      {!saved && <div className="note warn stack" role="status"><p>{busy ? "Saqlanmoqda…" : "Natija saqlanmadi."}</p>{!busy && <button className="btn" onClick={() => save(results)}>Qayta saqlash</button>}</div>}
      {wrong.length > 0 && <section className="stack"><h2>Ertaga qaytadigan so&apos;zlar</h2><div className="list">{wrong.map((w) => <div key={w.word} className="item"><div className="tight"><h3 lang="en">{w.word}</h3><span className="small mute">{w.uz}</span></div></div>)}</div></section>}
      <div className="stack"><button className="btn full" onClick={back}>Tayyor</button><button className="btn plain full" disabled={!saved || busy} onClick={() => run(again)}>Yana 10 ta so&apos;z</button></div>
    </>;
  }
  const w = list[i], ok = picked !== undefined && (w.type ? same(picked, w.word) : picked === w.uz);
  const pick = (o: string) => { if (picked !== undefined) return; setPicked(o); buzz((w.type ? same(o, w.word) : o === w.uz) ? "success" : "error"); };
  const next = () => {
    const r = [...results, { word: w.word, ok }];
    setResults(r); setPicked(undefined); setTyped(""); setI(i + 1);
    if (i + 1 === list.length) void save(r);
  };
  return <>
    <div className="tight" style={{ gap: 8 }}><div className="row between"><span className="small mute num">{i + 1}/{list.length}</span><span className="small mute">Yodlangan: {d.learned}</span></div>
      <div className="meter"><i style={{ width: `${(i / list.length) * 100}%`, background: "var(--main)" }} /></div></div>
    <h1 lang={w.type ? undefined : "en"} style={{ fontSize: 34 }}>{w.type ? w.uz : w.word}</h1>
    {w.type ? <form className="stack" onSubmit={(e) => { e.preventDefault(); if (typed.trim()) pick(typed); }}>
      <label className="field">Inglizchasini yozing<input key={w.word} autoFocus lang="en" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} readOnly={picked !== undefined} value={typed} onChange={(e) => setTyped(e.target.value)} /></label>
      {picked === undefined && <button className="btn full" disabled={!typed.trim()}>Tekshirish</button>}</form>
      : <div className="stack" role="group" aria-label="Tarjimasini tanlang">{w.options.map((o) =>
        <button key={o} className={`opt card${picked ? (o === w.uz ? " right" : o === picked ? " wrong" : "") : ""}`} disabled={!!picked} onClick={() => pick(o)}>{o}</button>)}</div>}
    {picked !== undefined && <div className="stack" role="status"><p>{ok ? "To'g'ri." : `Xato. To'g'ri javob: ${w.type ? w.word : w.uz}.`} <span lang="en" className="mute">{w.example}</span></p><button className="btn full" onClick={next}>Keyingisi</button></div>}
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
    <section className="hero"><div>{phase === "end" ? <><span className="mute">Natijangiz</span><p className="band num">{score}</p></> : <><h2>60 soniya, {d.level} so&apos;zlari</h2><p className="mute">To&apos;g&apos;ri javob 1 ball beradi, xato 1 ball oladi.</p></>}</div>
      <p className="mute">Eng yaxshi natija: <b className="num">{Math.max(best, phase === "end" ? score : 0)}</b></p><button className="btn full" onClick={start}>{phase === "end" ? "Yana o'ynash" : "Boshlash"}</button></section>
    <button className="btn plain full" onClick={back}>Chiqish</button></>;
  return <>
    <div className="row between"><span className="tag num" role="timer">{left} soniya</span><span className="tag num">Ball: {score}</span></div>
    <h1 lang="en" style={{ fontSize: 34 }}>{card!.w.word}</h1>
    <div className="stack">{card!.options.map((o) => <button key={o} className="opt card" style={{ minHeight: 64 }} onClick={() => pick(o)}>{o}</button>)}</div>
    <p className="small mute" role="status">{flash}</p>
  </>;
}
