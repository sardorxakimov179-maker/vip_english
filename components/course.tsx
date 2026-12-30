"use client";
import { Check, Languages, Lock, Sigma, Trophy } from "lucide-react";
import { useEffect } from "react";
import { SKILL, remember, tr } from "@/lib/client";
import { EXAM_PASS, PASS, courseId } from "@/lib/course-id";
import type { Exam, Step, Week } from "@/lib/course";
import { LEVELS, type Cefr } from "@/lib/levels";
import { isLesson } from "@/lib/lesson";
import type { Skill } from "@/lib/types";
import { LevelCard, Meter, confetti } from "./fx";
import { OwnLevel } from "./student";
import { Item, LevelChips, SkillTile, Slide, useData, useKept, useOpen, useRefresh, useShell } from "./ui";

interface Extra { id: string; title: string; skill: Skill; minutes: number; questions: number; best: number | null; percent: number | null; tries: number; lesson: boolean }
/** `open`: shu haftagacha ochiq, `own`: o'quvchining darajasi, `top`: yetib kelgan eng yuqori darajasi */
interface Data { level: Cefr; own: Cefr; top: Cefr; open: number; current: number; done: number; total: number; weeks: Week[]; exam: Exam | null; extra: Extra[] }
const Words = () => <span className="tile" style={{ background: "var(--main)" }} aria-hidden><Languages size={20} /></span>;

/** O'quvchi: darajaning 12 haftalik dasturi, imtihoni va o'qituvchi qo'shgan mashqlar */
export function Course() {
  const { go } = useShell();
  const [picked, setLevel] = useKept<Cefr | undefined>("practice-level", undefined);
  const { data, fallback, reload } = useData<Data>("course", picked ? { level: picked } : {}, true), home = useData("home", {}, true);
  const [busy, start] = useOpen();
  useRefresh(reload);
  const level = picked ?? data?.level ?? home.data?.level ?? "A1";
  const now = data && data.open === data.current ? data.weeks.find((w) => w.n === data.current) : undefined;
  return <>
    <div className="stack"><h1>{tr("Mashqlar")}</h1><LevelChips value={level} onChange={setLevel} />
      <LevelCard level={level} value={data?.total ? (data.done / data.total) * 100 : 0} note={data ? tr("{n}/{total} ish bajarilgan", { n: data.done, total: data.total }) : "…"}>
        {data && home.data && <OwnLevel level={level} own={home.data.level} top={home.data.top} userId={home.data.me.id} onDone={async () => { await Promise.all([home.reload(), reload()]); }} />}</LevelCard></div>
    <Slide at={LEVELS.indexOf(level)}>{!data ? fallback : <>
      {!data.open && <p className="note">{tr("{level} darajasi hali ochilmagan. Avval {from} imtihonidan o'ting.", { level, from: data.top })}</p>}
      {now && <section className="hero">
        <div className="tight"><span className="small mute">{tr("{n}-hafta", { n: now.n })}</span><h2>{tr(now.title)}</h2></div>
        <Meter value={(now.done / now.total) * 100} color="var(--gold)" />
        <div className="row between"><span className="small mute num">{tr("{n}/{total} ish bajarilgan", { n: now.done, total: now.total })}</span></div>
        <button className="btn full" onClick={() => go({ name: "week", level, n: now.n })}>{now.done ? tr("Davom ettirish") : tr("Boshlash")}</button>
      </section>}
      <section className="stack"><h2>{tr("Haftalar")}</h2><div className="list">{data.weeks.map((w) => { const open = w.n <= data.open, all = w.done === w.total; return <Item key={w.n}
        lead={<span className={`place${open && all ? " ok" : ""}`} aria-hidden>{!open ? <Lock size={15} /> : all ? <Check size={17} /> : w.n}</span>}
        title={tr("{n}-hafta. {title}", { n: w.n, title: tr(w.title) })} sub={!open ? tr("Hali yopiq") : tr("{n}/{total} ish bajarilgan", { n: w.done, total: w.total })}
        onClick={open ? () => go({ name: "week", level, n: w.n }) : undefined} />; })}</div></section>
      {data.exam && <ExamCard e={data.exam} level={level} locked={!data.open} busy={busy} onStart={() => start(data.exam!)} />}
      {data.extra.length > 0 && <section className="stack"><div className="tight"><h2>{tr("Qo'shimcha mashqlar")}</h2><p className="small mute">{tr("Dasturdan tashqari, istagan payt ishlaysiz.")}</p></div>
        <div className="list" aria-busy={busy}>{data.extra.map((t) => <Item key={t.id} skill={t.skill} title={t.title} sub={[SKILL[t.skill], t.questions && t.skill !== "writing" ? tr("{n} savol", { n: t.questions }) : "", tr("{n} daqiqa", { n: t.minutes })].filter(Boolean).join(", ")}
          right={t.percent != null ? <span className="tag good num">{t.percent}%</span> : t.best != null ? <span className="tag good num">Band {t.best.toFixed(1)}</span> : t.tries ? <span className="tag warn">{tr("Tekshirilmoqda")}</span> : null}
          onClick={() => start(t)} />)}</div></section>}
      <div className="stack"><button className="card row" onClick={() => go({ name: "formulas", level })}><span className="tile" style={{ background: "var(--grammar)" }} aria-hidden><Sigma size={20} /></span><span className="tight"><h3>{tr("Formulalar")}</h3><span className="small mute">{tr("{level} darajasidagi 12 mavzu bir joyda", { level })}</span></span></button>
      <div className="pair">
        <button className="card" onClick={() => go({ name: "units" })}><Words /><h3>{tr("So'zlar va o'yin")}</h3></button>
        <button className="card" onClick={() => go({ name: "rating" })}><span className="tile" style={{ background: "var(--gold)", color: "#151b2c" }} aria-hidden><Trophy size={20} /></span><h3>{tr("Haftalik reyting")}</h3></button>
      </div></div>
    </>}</Slide>
  </>;
}

function ExamCard({ e, level, locked, busy, onStart }: { e: Exam; level: Cefr; locked: boolean; busy: boolean; onStart(): void }) {
  const next = LEVELS[LEVELS.indexOf(level) + 1];
  return <section className="card stack"><div className="row between"><h2>{tr("{level} imtihoni", { level })}</h2>
    {e.passed ? <span className="tag good num"><Check size={14} aria-hidden />{e.best}%</span> : e.best !== null && <span className="tag warn num">{tr("Eng yaxshisi: {n}%", { n: e.best })}</span>}</div>
    <div className="row wrap" style={{ gap: 6 }}><span className="tag">{tr("{n} savol", { n: e.questions })}</span><span className="tag">{tr("{n} daqiqa", { n: e.minutes })}</span><span className="tag now num">{next ? tr("{pass}% bo'lsa, {next} ochiladi", { pass: EXAM_PASS, next }) : tr("O'tish: {pass}%", { pass: EXAM_PASS })}</span></div>
    {locked ? null : e.today && !e.going ? <p className="note warn">{tr("Bugun topshirdingiz. Ertaga yana urinib ko'ring.")}</p>
      : <><button className={`btn full${e.passed ? " plain" : ""}`} disabled={busy} onClick={onStart}>{e.going ? tr("Davom ettirish") : tr("Imtihonni boshlash")}</button>
        <p className="small mute">{tr("Kuniga bir marta. Haftalarni tugatish shart emas.")}</p></>}
  </section>;
}

/** Bitta hafta: so'zlar, grammatika, to'rt ko'nikma va haftalik test */
export function WeekPage({ level, n }: { level: Cefr; n: number }) {
  const { go } = useShell();
  const { data, fallback, reload } = useData<Data>("course", { level }, true);
  const [busy, start] = useOpen();
  useRefresh(reload);
  const w = data?.weeks.find((x) => x.n === n), all = !!w && w.done === w.total;
  // Hafta tugaganda bir marta tabriklanadi
  useEffect(() => { if (all && remember(`vip-week-${level}-${n}`, "1") !== "1") confetti(); }, [all, level, n]);
  if (!data) return fallback;
  if (!w) return <p className="card mute">{tr("Topilmadi.")}</p>;
  const next = w.steps.find((s) => !s.done), later = data.weeks.find((x) => x.n === n + 1);
  const open = (s: Step) => (s.kind === "words" ? go({ name: "unit", id: s.id }) : start(s));
  const right = (s: Step) => {
    if (s.status === "in_progress") return <span className="tag warn">{tr("Davom etmoqda")}</span>;
    if (s.kind === "words") return s.done ? <span className="tag good"><Check size={14} aria-hidden />{tr("Bajarildi")}</span> : s.best ? <span className="tag num">{s.best}%</span> : null;
    if (s.kind === "writing" || s.kind === "speaking") return s.band != null ? <span className="tag good num">Band {s.band.toFixed(1)}</span> : s.done ? <span className="tag good"><Check size={14} aria-hidden />{tr("Topshirildi")}</span> : s.best !== null ? <span className="tag warn">{tr("Chala")}</span> : null;
    return s.best !== null ? <span className={`tag num ${s.done ? "good" : "warn"}`}>{s.best}%</span> : null;
  };
  return <>
    <div className="stack"><div className="tight"><span className="small mute">{level}, {tr("{n}-hafta", { n })}</span><h1>{tr(w.title)}</h1><p className="mute num">{tr("{n}/{total} ish bajarilgan", { n: w.done, total: w.total })}</p></div>
      <Meter value={(w.done / w.total) * 100} color={all ? "var(--good)" : undefined} /></div>
    <div className="list" aria-busy={busy}>{w.steps.map((s) => <Item key={s.id} skill={s.kind === "words" ? undefined : s.kind} lead={s.kind === "words" ? <Words /> : undefined}
      title={courseId(s.id)?.quiz ? tr("Haftalik test") : s.title}
      sub={s.kind === "words" ? tr("So'z yodlash") : isLesson(s.id) ? tr("Dars va mashq, {n} daqiqa", { n: s.minutes! + 5 }) : courseId(s.id)?.quiz ? tr("Shu hafta o'tilganlari, {n} daqiqa", { n: s.minutes! }) : `${SKILL[s.kind]}, ${tr("{n} daqiqa", { n: s.minutes! })}`}
      right={right(s) ?? (s === next ? <span className="tag now">{tr("Navbatdagi")}</span> : null)} onClick={() => open(s)} />)}</div>
    {all ? <section className="note good stack"><h2>{tr("Bu hafta tugadi. Barakalla!")}</h2>{later && later.n <= data.open && <button className="btn full" onClick={() => go({ name: "week", level, n: n + 1 })}>{tr("{n}-haftaga o'tish", { n: n + 1 })}</button>}</section>
      : <p className="small mute">{tr("Hammasini bajaring, testlarda kamida {pass}% oling.", { pass: PASS })}</p>}
  </>;
}
