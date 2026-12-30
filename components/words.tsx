"use client";
import { Check, Flame, Timer } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, buzz, tr } from "@/lib/client";
import { LEVELS, type Cefr } from "@/lib/levels";
import type { Word } from "@/lib/words";
import { Count, LevelCard, Mascot, Meter, Ring, confetti, sparks } from "./fx";
import { Places, type Rating } from "./rating";
import { OwnLevel } from "./student";
import { Item, LevelChips, Slide, useData, useKept, useRun, useShell } from "./ui";
import { UnitGroups } from "./units";

interface Data {
  level: Cefr; learned: number; all: Word[];
  session: (Word & { box: number | null; also: string[] })[];
  units: { id: string; title: string; n: number | null; own: boolean; count: number; seen: number; learned: number; score: number | null }[];
}
interface UnitData { id: string; title: string; level: Cefr; words: (Word & { box: number | null })[]; best: number | null; rating: Rating }
const shuffle = <T,>(a: T[]) => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
const optionsFor = (w: Word, all: Word[], n: number) => shuffle([w.uz, ...shuffle([...new Set(all.map((x) => x.uz))].filter((x) => x !== w.uz)).slice(0, n - 1)]);
const same = (a: string, b: string) => a.trim().toLowerCase().replace(/[’`]/g, "'") === b.toLowerCase().replace(/[’`]/g, "'");
const WordRow = ({ w, tag }: { w: Word; tag?: React.ReactNode }) => <div className="item"><div className="tight grow"><h3><span lang="en">{w.word}</span> <span className="mute" style={{ fontWeight: 400 }}>{w.uz}</span></h3>{w.example && <span className="small mute" lang="en">{w.example}</span>}</div>{tag}</div>;

const sum = (l: number[]) => l.reduce((a, b) => a + b, 0);

export function Units() {
  const { go } = useShell();
  const [picked, setLevel] = useKept<Cefr | undefined>("units-level", undefined);
  const { data, fallback } = useData<Data>("words", picked ? { level: picked } : {}, true), home = useData("home", {}, true);
  const level = picked ?? data?.level, all = sum((data?.units ?? []).map((u) => u.count)), did = sum((data?.units ?? []).map((u) => u.learned));
  return <>
    <div className="tight"><h1>{tr("So'zlar")}</h1><p className="mute">{tr("Unitni tanlang: so'zlarini yodlang, keyin 60 soniyalik o'yinda sinang.")}</p></div>
    <div className="stack"><LevelChips value={level} onChange={setLevel} />
      {level && <LevelCard level={level} value={all ? (did / all) * 100 : 0} note={data ? tr("{n}/{total} so'z yodlangan", { n: did, total: all }) : "…"}>{home.data && <OwnLevel level={level} own={home.data.level} top={home.data.top} userId={home.data.me.id} onDone={home.reload} />}</LevelCard>}</div>
    <Slide at={level ? LEVELS.indexOf(level) : 0}>{!data ? fallback : data.units.length ? <UnitGroups list={data.units} row={(u, title, week) =>
      <Item key={u.id} title={title} sub={week + (u.seen ? tr("{n} ta so'z, {seen} tasi boshlangan, {learned} tasi yodlangan", { n: u.count, seen: u.seen, learned: u.learned }) : tr("{n} ta so'z", { n: u.count }))}
        right={(u.score !== null || u.learned === u.count) && <span className="tags">{u.learned === u.count && <span className="tag good"><Check size={14} aria-hidden />{tr("Yodlandi")}</span>}{u.score !== null && <span className="tag num"><Timer size={14} aria-hidden />{tr("O'yin: {n}", { n: u.score })}</span>}</span>}
        onClick={() => go({ name: "unit", id: u.id })} />} /> : <p className="card mute">{tr("Bu darajada hali unit yo'q.")}</p>}</Slide>
  </>;
}

/** O'quvchi: bitta unit. Yodlash, o'yin, reyting va so'zlar ro'yxati */
export function UnitHome({ id }: { id: string }) {
  const { go } = useShell();
  const { data, fallback } = useData<UnitData>("unit", { id }, true);
  if (!data) return fallback;
  const did = data.words.filter((w) => (w.box ?? 0) >= 3).length;
  return <>
    <div className="stack"><div className="tight"><h1>{tr(data.title)}</h1><p className="mute">{tr("{level}, {n} ta so'z, {learned} tasi yodlangan", { level: data.level, n: data.words.length, learned: did })}</p></div><Meter value={(did / data.words.length) * 100} color="var(--good)" /></div>
    <button className="btn full" onClick={() => go({ name: "words", unit: id })}>{tr("So'zlarni yodlash")}</button>
    <section className="hero"><div className="tight"><h2>{tr("60 soniya o'yini")}</h2><p className="mute">{tr("Shu unitdan nechta so'z topasiz?")}{data.best !== null ? ` ${tr("Rekordingiz: {n}", { n: data.best })}` : ""}</p></div>
      <button className="btn full" onClick={() => go({ name: "game", id })}><Timer size={18} aria-hidden />{tr("O'ynash")}</button></section>
    <section className="stack"><h2>{tr("Shu haftalik reyting")}</h2><Places r={data.rating} /></section>
    <details className="card"><summary><b>{tr("Unitdagi so'zlar")}</b></summary><div style={{ margin: "8px -16px -16px" }}>{data.words.map((w) => <WordRow key={w.word} w={w} tag={(w.box ?? 0) >= 3 && <Check size={18} color="var(--good)" aria-label={tr("Yodlangan")} />} />)}</div></details>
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
  const end = i >= list.length, wrong = end ? list.filter((w) => log.current.some((r) => r.word === w.word && !r.ok)) : [], part = list.length ? 1 - wrong.length / list.length : 0;
  useEffect(() => { if (end && part >= .8) confetti(); }, [end, part]);
  if (!list.length) return <><h1>{tr("Bugungi so'zlar tugadi")}</h1><p>{tr("Takrorlash vaqti kelgan so'z yo'q. Ertaga yana kiring yoki boshqa darajadagi unitni oching.")}</p><button className="btn full" onClick={back}>{tr("Tayyor")}</button></>;
  if (intro) return <>
    <div className="tight"><h1>{tr("Yangi so'zlar")}</h1><p className="mute">{tr("Avval o'qib chiqing, keyin o'zingizni sinaysiz.")}</p></div>
    <div className="list">{list.filter((w) => w.box === null).map((w) => <WordRow key={w.word} w={w} />)}</div>
    <button className="btn full" onClick={() => setIntro(false)}>{tr("Mashqni boshlash")}</button></>;
  if (end) return <>
      <section className="hero"><div className="row"><Ring value={part * 100}><b className="num">{list.length - wrong.length}/{list.length}</b></Ring><div className="tight grow"><span className="mute">{tr("To'g'ri topildi")}</span><h2>{part === 1 ? tr("Hammasi to'g'ri. Zo'r!") : part >= .8 ? tr("Zo'r natija!") : tr("Yaxshi. Xato so'zlar ertaga yana so'raladi.")}</h2></div></div></section>
      {!saved && <div className="note warn stack" role="status"><p>{busy ? tr("Saqlanmoqda…") : tr("Natija saqlanmadi.")}</p>{!busy && <button className="btn" onClick={finish}>{tr("Qayta saqlash")}</button>}</div>}
      {wrong.length > 0 && <section className="stack"><h2>{tr("Ertaga qaytadigan so'zlar")}</h2><div className="list">{wrong.map((w) => <WordRow key={w.word} w={w} />)}</div></section>}
      <div className="stack"><button className="btn full" onClick={back}>{tr("Tayyor")}</button><button className="btn plain full" disabled={!saved || busy} onClick={() => run(again)}>{tr("Yana 10 ta so'z")}</button></div>
    </>;
  const w = list[i], right = (o: string) => (w.type ? same(o, w.word) || w.also.some((x) => same(o, x)) : o === w.uz), ok = picked !== undefined && right(picked);
  const pick = (o: string, el: Element | null) => { if (picked !== undefined) return; setPicked(o); buzz(right(o) ? "success" : "error"); if (right(o)) sparks(el); };
  const next = () => {
    log.current.push({ word: w.word, ok });
    setPicked(undefined); setTyped(""); setI(i + 1);
    if (i + 1 === list.length) void finish();
  };
  return <>
    <div className="tight" style={{ gap: 8 }}><div className="row between"><span className="small mute num">{i + 1}/{list.length}</span><span className="small mute">{tr("Yodlangan: {n}", { n: d.learned })}</span></div>
      <Meter value={((i + (picked === undefined ? 0 : 1)) / list.length) * 100} /></div>
    <Slide at={i}><h1 lang={w.type ? undefined : "en"} style={{ fontSize: 34 }}>{w.type ? w.uz : w.word}</h1>
    {w.type ? <form className="stack" onSubmit={(e) => { e.preventDefault(); if (typed.trim()) pick(typed, e.currentTarget.querySelector("input")); }}>
      <label className="field">{tr("Inglizchasini yozing")}<input autoFocus lang="en" className={picked === undefined ? "" : ok ? "right" : "wrong"} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} readOnly={picked !== undefined} value={typed} onChange={(e) => setTyped(e.target.value)} /></label>
      {picked === undefined && <button className="btn full" disabled={!typed.trim()}>{tr("Tekshirish")}</button>}</form>
      : <div className="stack" role="group" aria-label={tr("Tarjimasini tanlang")}>{w.options.map((o) =>
        <button key={o} className={`opt card${picked ? (o === w.uz ? " right" : o === picked ? " wrong" : "") : ""}`} disabled={!!picked} onClick={(e) => pick(o, e.currentTarget)}>{o}</button>)}</div>}
    {picked !== undefined && <div className="stack" role="status"><p>{!ok ? tr("Xato. To'g'ri javob: {word}.", { word: w.type ? w.word : w.uz }) : w.type && !same(picked, w.word) ? tr("To'g'ri. Yana bir varianti: {word}.", { word: w.word }) : tr("To'g'ri.")} <span lang="en" className="mute">{w.example}</span></p><button className="btn full" onClick={next}>{tr("Keyingisi")}</button></div>}</Slide>
  </>;
}

/* ---------- 60 soniyalik unit o'yini ---------- */

const GAME = 60;
export function Game({ id }: { id: string }) {
  const { back } = useShell();
  const { data, fallback, reload } = useData<UnitData>("unit", { id }, true);
  const [round, setRound] = useState(0);
  if (!data) return fallback;
  if (new Set(data.words.map((w) => w.uz.toLowerCase())).size < 4) return <><h1>{tr(data.title)}</h1><p className="card mute">{tr("O'yin uchun unitda kamida 4 ta so'z bo'lishi kerak.")}</p><button className="btn full" onClick={back}>{tr("Orqaga")}</button></>;
  return <Play key={round} u={data} again={async () => { await reload(); setRound((r) => r + 1); }} />;
}

function Play({ u, again }: { u: UnitData; again(): Promise<void> }) {
  const { back } = useShell();
  const [phase, setPhase] = useState<"count" | "play" | "end">("count");
  const [left, setLeft] = useState(3), [score, setScore] = useState(0), [combo, setCombo] = useState(0);
  const [card, setCard] = useState<{ n: number; w: Word; flip: boolean; options: string[] }>(), [picked, setPicked] = useState<string>();
  const [res, setRes] = useState<{ score: number; best: number; rating: Rating }>();
  const deck = useRef<Word[]>([]), lap = useRef(-1), log = useRef<[string, string][]>([]), missed = useRef(new Map<string, Word>());
  const lock = useRef(false), wait = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [busy, run] = useRun();
  const deal = () => {
    // Unit tugasa, qaytadan aralashadi va yo'nalish almashadi: endi o'zbekchadan inglizchaga
    if (!deck.current.length) { deck.current = shuffle(u.words); lap.current++; }
    const w = deck.current.pop()!, flip = lap.current % 2 === 1, rest = u.words.filter((x) => x.uz.toLowerCase() !== w.uz.toLowerCase());
    setCard((c) => ({ n: (c?.n ?? 0) + 1, w, flip, options: flip ? shuffle([w.word, ...shuffle(rest.map((x) => x.word)).slice(0, 3)]) : optionsFor(w, rest, 4) }));
    setPicked(undefined); lock.current = false;
  };
  const save = () => run(async () => { const r = await api("game", { unit: u.id, answers: log.current }); setRes(r); if (r.score > (u.best ?? 0)) { confetti(); buzz("success"); } });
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
  if (phase === "count") return <section className="hero" style={{ textAlign: "center" }}><h2>{tr(u.title)}</h2><p key={left} className="band num beat" role="timer" style={{ fontSize: 96 }}>{left}</p>
    <p className="mute">{tr("To'g'ri javobni tanlang. Xato qilsangiz, to'g'risi ko'rsatiladi va bir soniya ketadi.")}</p></section>;
  if (phase === "end") {
    const n = res?.score ?? score, record = !!res && n > (u.best ?? 0);
    return <>
      <section className="hero"><div className="row between"><div><span className="mute">{tr("60 soniyada topdingiz")}</span><p className="band num"><Count to={n} /></p><span className="mute">{tr("ta so'z")}</span></div>{record && <span className="pop"><Mascot size={104} happy /></span>}</div>
        {res && <p>{u.best === null ? tr("Birinchi natijangiz yozildi.") : n > u.best ? tr("Yangi rekord! Avvalgisi {n} edi.", { n: u.best }) : tr("Shu haftadagi eng yaxshi natijangiz: {n}", { n: res.best })}</p>}
        <button className="btn full" disabled={busy || !res} onClick={() => run(again)}>{tr("Yana o'ynash")}</button></section>
      {!res && <div className="note warn stack" role="status"><p>{busy ? tr("Natija saqlanmoqda…") : tr("Natija saqlanmadi.")}</p>{!busy && <button className="btn" onClick={save}>{tr("Qayta saqlash")}</button>}</div>}
      {res && <section className="stack"><h2>{tr("Shu haftalik reyting")}</h2><Places r={res.rating} /></section>}
      {missed.current.size > 0 && <section className="stack"><h2>{tr("Takrorlab oling")}</h2><div className="list">{[...missed.current.values()].map((w) => <WordRow key={w.word} w={w} />)}</div></section>}
      <button className="btn plain full" onClick={back}>{tr("Tayyor")}</button></>;
  }
  const { n: turn, w, flip, options } = card!, good = flip ? w.word : w.uz;
  const pick = (o: string, el: Element) => {
    if (lock.current) return;
    lock.current = true;
    const ok = o === good;
    log.current.push([w.word, o]); setPicked(o); buzz(ok ? "success" : "error");
    if (ok) { setScore((s) => s + 1); setCombo((c) => c + 1); sparks(el); } else { setCombo(0); missed.current.set(w.word, w); }
    wait.current = setTimeout(deal, ok ? 180 : 1200);
  };
  return <>
    <div className="tight" style={{ gap: 8 }}><div className="row between"><span className={`tag num${left <= 10 ? " bad hurry" : ""}`} role="timer">{tr("{n} soniya", { n: left })}</span>{combo >= 3 && <span key={combo} className="tag warn num pop"><Flame className="flame" size={14} aria-hidden />{tr("{n} ta ketma-ket", { n: combo })}</span>}<span key={`s${score}`} className="tag good num pop">{tr("Topildi: {n}", { n: score })}</span></div>
      <Meter fast value={(left / GAME) * 100} color={left <= 10 ? "var(--bad)" : undefined} /></div>
    <div key={turn} className="deal"><div className="tight"><span className="small mute">{flip ? tr("Inglizchasi qaysi?") : tr("Tarjimasi qaysi?")}</span><h1 lang={flip ? undefined : "en"} style={{ fontSize: 34, minHeight: "2.4em" }}>{flip ? w.uz : w.word}</h1></div>
      <div className="stack" lang={flip ? "en" : undefined}>{options.map((o) => <button key={o} className={`opt card${picked === undefined ? "" : o === good ? " right" : o === picked ? " wrong" : ""}`} style={{ minHeight: 60 }} onClick={(e) => pick(o, e.currentTarget)}>{o}</button>)}</div></div>
  </>;
}
