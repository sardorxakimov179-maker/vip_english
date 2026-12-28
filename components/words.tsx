"use client";
import { Check, Flame, Timer } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import type { Cefr } from "@/lib/levels";
import type { Word } from "@/lib/words";
import { Places, type Rating } from "./rating";
import { Item, LevelChips, buzz, useData, useKept, useRun, useShell } from "./ui";

interface Data {
  level: Cefr; learned: number; all: Word[];
  session: (Word & { box: number | null; also: string[] })[];
  units: { id: string; title: string; count: number; seen: number; learned: number; score: number | null }[];
}
interface UnitData { id: string; title: string; level: Cefr; words: (Word & { box: number | null })[]; best: number | null; rating: Rating }
const shuffle = <T,>(a: T[]) => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
const optionsFor = (w: Word, all: Word[], n: number) => shuffle([w.uz, ...shuffle([...new Set(all.map((x) => x.uz))].filter((x) => x !== w.uz)).slice(0, n - 1)]);
const same = (a: string, b: string) => a.trim().toLowerCase().replace(/[’`]/g, "'") === b.toLowerCase().replace(/[’`]/g, "'");
const WordRow = ({ w, tag }: { w: Word; tag?: React.ReactNode }) => <div className="item"><div className="tight grow"><h3><span lang="en">{w.word}</span> <span className="mute" style={{ fontWeight: 400 }}>{w.uz}</span></h3>{w.example && <span className="small mute" lang="en">{w.example}</span>}</div>{tag}</div>;

export function Units() {
  const { go } = useShell();
  const [level, setLevel] = useKept<Cefr | undefined>("units-level", undefined);
  const { data, fallback } = useData<Data>("words", level ? { level } : {});
  return <>
    <div className="tight"><h1>So&apos;zlar</h1><p className="mute">Unitni tanlang: so&apos;zlarini yodlang, keyin 60 soniyalik o&apos;yinda sinang.</p></div>
    <LevelChips value={level ?? data?.level} onChange={setLevel} />
    {!data ? fallback : data.units.length ? <div className="list">{data.units.map((u, i) =>
      <Item key={u.id} title={`${i + 1}-unit. ${u.title}`} sub={u.seen ? `${u.count} ta so'z, ${u.seen} tasi boshlangan, ${u.learned} tasi yodlangan` : `${u.count} ta so'z`}
        right={(u.score !== null || u.learned === u.count) && <span className="tags">{u.learned === u.count && <span className="tag good"><Check size={14} aria-hidden />Yodlandi</span>}{u.score !== null && <span className="tag num"><Timer size={14} aria-hidden />O&apos;yin: {u.score}</span>}</span>}
        onClick={() => go({ name: "unit", id: u.id })} />)}</div> : <p className="card mute">Bu darajada hali unit yo&apos;q.</p>}
  </>;
}

/** O'quvchi: bitta unit. Yodlash, o'yin, reyting va so'zlar ro'yxati */
export function UnitHome({ id }: { id: string }) {
  const { go } = useShell();
  const { data, fallback } = useData<UnitData>("unit", { id });
  if (!data) return fallback;
  return <>
    <div className="tight"><h1>{data.title}</h1><p className="mute">{data.level}, {data.words.length} ta so&apos;z, {data.words.filter((w) => (w.box ?? 0) >= 3).length} tasi yodlangan</p></div>
    <button className="btn full" onClick={() => go({ name: "words", unit: id })}>So&apos;zlarni yodlash</button>
    <section className="hero"><div className="tight"><h2>60 soniya o&apos;yini</h2><p className="mute">Shu unitdan nechta so&apos;z topasiz?{data.best !== null ? ` Rekordingiz: ${data.best}` : ""}</p></div>
      <button className="btn full" onClick={() => go({ name: "game", id })}><Timer size={18} aria-hidden />O&apos;ynash</button></section>
    <section className="stack"><h2>Shu haftalik reyting</h2><Places r={data.rating} /></section>
    <details className="card"><summary><b>Unitdagi so&apos;zlar</b></summary><div style={{ margin: "8px -16px -16px" }}>{data.words.map((w) => <WordRow key={w.word} w={w} tag={(w.box ?? 0) >= 3 && <Check size={18} color="var(--good)" aria-label="Yodlangan" />} />)}</div></details>
  </>;
}

export function Words({ unit }: { unit?: string }) {
  const { data, fallback, reload } = useData<Data>("words", unit ? { unit } : {});
  const [round, setRound] = useState(0);
  if (!data) return fallback;
  return <Learn key={round} d={data} again={async () => { await reload(); setRound((r) => r + 1); }} />;
}

function Learn({ d, again }: { d: Data; again(): Promise<void> }) {
  const { back } = useShell();
  // Yangi so'z avval ko'rsatiladi, tanish so'z tanlanadi, yaxshi tanish so'z esa yozib topiladi
  const [list] = useState(() => d.session.map((w) => ({ ...w, options: optionsFor(w, d.all, 4), type: (w.box ?? 0) >= 2 })));
  const [intro, setIntro] = useState(() => d.session.some((w) => w.box === null));
  const [i, setI] = useState(0), [picked, setPicked] = useState<string>(), [typed, setTyped] = useState("");
  const [saved, setSaved] = useState(false);
  const [busy, run] = useRun();
  const log = useRef<{ word: string; ok: boolean; sent?: boolean }[]>([]), since = useRef(0);
  // Yarmida chiqib ketsa ham, topilgan so'zlar saqlanadi
  const push = useCallback(async (leaving = false) => {
    const part = log.current.filter((x) => !x.sent), spent = Date.now() - since.current;
    if (!part.length) return;
    part.forEach((x) => { x.sent = true; }); since.current = Date.now();
    try { await api("wordsDone", { results: part.map(({ word, ok }) => ({ word, ok })), seconds: spent / 1000 }, leaving); }
    catch (e) { part.forEach((x) => { x.sent = false; }); since.current -= spent; throw e; }
  }, []);
  useEffect(() => {
    since.current = Date.now();
    const leave = () => { if (document.visibilityState === "hidden") void push(true).catch(() => {}); };
    document.addEventListener("visibilitychange", leave);
    return () => { document.removeEventListener("visibilitychange", leave); void push(true).catch(() => {}); };
  }, [push]);
  const finish = () => run(async () => { await push(); setSaved(true); });
  if (!list.length) return <><h1>Bugungi so&apos;zlar tugadi</h1><p>Takrorlash vaqti kelgan so&apos;z yo&apos;q. Ertaga yana kiring yoki boshqa darajadagi unitni oching.</p><button className="btn full" onClick={back}>Tayyor</button></>;
  if (intro) return <>
    <div className="tight"><h1>Yangi so&apos;zlar</h1><p className="mute">Avval o&apos;qib chiqing, keyin o&apos;zingizni sinaysiz.</p></div>
    <div className="list">{list.filter((w) => w.box === null).map((w) => <WordRow key={w.word} w={w} />)}</div>
    <button className="btn full" onClick={() => setIntro(false)}>Mashqni boshlash</button></>;
  if (i >= list.length) {
    const wrong = list.filter((w) => log.current.some((r) => r.word === w.word && !r.ok));
    return <>
      <section className="hero"><div><span className="mute">To&apos;g&apos;ri topildi</span><p className="band num">{list.length - wrong.length}/{list.length}</p></div></section>
      {!saved && <div className="note warn stack" role="status"><p>{busy ? "Saqlanmoqda…" : "Natija saqlanmadi."}</p>{!busy && <button className="btn" onClick={finish}>Qayta saqlash</button>}</div>}
      {wrong.length > 0 && <section className="stack"><h2>Ertaga qaytadigan so&apos;zlar</h2><div className="list">{wrong.map((w) => <WordRow key={w.word} w={w} />)}</div></section>}
      <div className="stack"><button className="btn full" onClick={back}>Tayyor</button><button className="btn plain full" disabled={!saved || busy} onClick={() => run(again)}>Yana 10 ta so&apos;z</button></div>
    </>;
  }
  const w = list[i], right = (o: string) => (w.type ? same(o, w.word) || w.also.some((x) => same(o, x)) : o === w.uz), ok = picked !== undefined && right(picked);
  const pick = (o: string) => { if (picked !== undefined) return; setPicked(o); buzz(right(o) ? "success" : "error"); };
  const next = () => {
    log.current.push({ word: w.word, ok });
    setPicked(undefined); setTyped(""); setI(i + 1);
    if (i + 1 === list.length) void finish();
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
    {picked !== undefined && <div className="stack" role="status"><p>{!ok ? `Xato. To'g'ri javob: ${w.type ? w.word : w.uz}.` : w.type && !same(picked, w.word) ? `To'g'ri. Yana bir varianti: ${w.word}.` : "To'g'ri."} <span lang="en" className="mute">{w.example}</span></p><button className="btn full" onClick={next}>Keyingisi</button></div>}
  </>;
}

/* ---------- 60 soniyalik unit o'yini ---------- */

const GAME = 60;
export function Game({ id }: { id: string }) {
  const { back } = useShell();
  const { data, fallback, reload } = useData<UnitData>("unit", { id });
  const [round, setRound] = useState(0);
  if (!data) return fallback;
  if (new Set(data.words.map((w) => w.uz.toLowerCase())).size < 4) return <><h1>{data.title}</h1><p className="card mute">O&apos;yin uchun unitda kamida 4 ta so&apos;z bo&apos;lishi kerak.</p><button className="btn full" onClick={back}>Orqaga</button></>;
  return <Play key={round} u={data} again={async () => { await reload(); setRound((r) => r + 1); }} />;
}

function Play({ u, again }: { u: UnitData; again(): Promise<void> }) {
  const { back } = useShell();
  const [phase, setPhase] = useState<"count" | "play" | "end">("count");
  const [left, setLeft] = useState(3), [score, setScore] = useState(0), [combo, setCombo] = useState(0);
  const [card, setCard] = useState<{ w: Word; flip: boolean; options: string[] }>(), [picked, setPicked] = useState<string>();
  const [res, setRes] = useState<{ score: number; best: number; rating: Rating }>();
  const deck = useRef<Word[]>([]), lap = useRef(-1), log = useRef<[string, string][]>([]), missed = useRef(new Map<string, Word>());
  const lock = useRef(false), wait = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [busy, run] = useRun();
  const deal = () => {
    // Unit tugasa, qaytadan aralashadi va yo'nalish almashadi: endi o'zbekchadan inglizchaga
    if (!deck.current.length) { deck.current = shuffle(u.words); lap.current++; }
    const w = deck.current.pop()!, flip = lap.current % 2 === 1, rest = u.words.filter((x) => x.uz.toLowerCase() !== w.uz.toLowerCase());
    setCard({ w, flip, options: flip ? shuffle([w.word, ...shuffle(rest.map((x) => x.word)).slice(0, 3)]) : optionsFor(w, rest, 4) });
    setPicked(undefined); lock.current = false;
  };
  const save = () => run(async () => setRes(await api("game", { unit: u.id, answers: log.current })));
  useEffect(() => {
    if (phase === "end") return;
    const end = Date.now() + (phase === "count" ? 3 : GAME) * 1000;
    const t = setInterval(() => {
      const l = Math.max(0, Math.ceil((end - Date.now()) / 1000)); setLeft(l);
      if (l) return;
      clearInterval(t);
      if (phase === "count") { deal(); setLeft(GAME); setPhase("play"); } else { clearTimeout(wait.current); setPhase("end"); void save(); }
    }, 100);
    return () => { clearInterval(t); clearTimeout(wait.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);
  if (phase === "count") return <section className="hero" style={{ textAlign: "center" }}><h2>{u.title}</h2><p className="band num" role="timer" style={{ fontSize: 96 }}>{left}</p>
    <p className="mute">To&apos;g&apos;ri javobni tanlang. Xato qilsangiz, to&apos;g&apos;risi ko&apos;rsatiladi va bir soniya ketadi.</p></section>;
  if (phase === "end") {
    const n = res?.score ?? score;
    return <>
      <section className="hero"><div><span className="mute">60 soniyada topdingiz</span><p className="band num">{n}</p><span className="mute">ta so&apos;z</span></div>
        {res && <p>{u.best === null ? "Birinchi natijangiz yozildi." : n > u.best ? `Yangi rekord! Avvalgisi ${u.best} edi.` : `Shu haftadagi eng yaxshi natijangiz: ${res.best}`}</p>}
        <button className="btn full" disabled={busy || !res} onClick={() => run(again)}>Yana o&apos;ynash</button></section>
      {!res && <div className="note warn stack" role="status"><p>{busy ? "Natija saqlanmoqda…" : "Natija saqlanmadi."}</p>{!busy && <button className="btn" onClick={save}>Qayta saqlash</button>}</div>}
      {res && <section className="stack"><h2>Shu haftalik reyting</h2><Places r={res.rating} /></section>}
      {missed.current.size > 0 && <section className="stack"><h2>Takrorlab oling</h2><div className="list">{[...missed.current.values()].map((w) => <WordRow key={w.word} w={w} />)}</div></section>}
      <button className="btn plain full" onClick={back}>Tayyor</button></>;
  }
  const { w, flip, options } = card!, good = flip ? w.word : w.uz;
  const pick = (o: string) => {
    if (lock.current) return;
    lock.current = true;
    const ok = o === good;
    log.current.push([w.word, o]); setPicked(o); buzz(ok ? "success" : "error");
    if (ok) { setScore((s) => s + 1); setCombo((c) => c + 1); } else { setCombo(0); missed.current.set(w.word, w); }
    wait.current = setTimeout(deal, ok ? 180 : 1200);
  };
  return <>
    <div className="tight" style={{ gap: 8 }}><div className="row between"><span className="tag num" role="timer">{left} soniya</span>{combo >= 3 && <span className="tag warn num"><Flame size={14} aria-hidden />{combo} ta ketma-ket</span>}<span className="tag good num">Topildi: {score}</span></div>
      <div className="meter"><i style={{ width: `${(left / GAME) * 100}%`, background: left <= 10 ? "var(--bad)" : "var(--main)", transition: "width .3s linear" }} /></div></div>
    <div className="tight"><span className="small mute">{flip ? "Inglizchasi qaysi?" : "Tarjimasi qaysi?"}</span><h1 lang={flip ? undefined : "en"} style={{ fontSize: 34, minHeight: "2.4em" }}>{flip ? w.uz : w.word}</h1></div>
    <div className="stack" lang={flip ? "en" : undefined}>{options.map((o) => <button key={o} className={`opt card${picked === undefined ? "" : o === good ? " right" : o === picked ? " wrong" : ""}`} style={{ minHeight: 60 }} onClick={() => pick(o)}>{o}</button>)}</div>
  </>;
}
