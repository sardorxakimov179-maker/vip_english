"use client";
import { Check, Flame, Languages, Trophy } from "lucide-react";
import { useState } from "react";
import { SKILL, SKILL_LIST, api, when } from "@/lib/client";
import { LEVELS, LEVEL_INFO, type Cefr } from "@/lib/levels";
import type { Skill } from "@/lib/types";
import { Item, LevelChips, Score, SkillTile, Stats, Steps, steps, useData, useKept, useRefresh, useRun, useShell } from "./ui";

interface Homework { id: number; test_id: string; due_at: string; note: string; title: string; skill: Skill; minutes: number; attempt_id: number | null; status: string | null; band: number; correct: number; total: number }

export function StudentHome({ first }: { first?: unknown }) {
  const { go, tab } = useShell();
  const { data, fallback, reload } = useData("home", {}, first);
  useRefresh(reload);
  const [busy, run] = useRun();
  if (!data) return fallback;
  const start = (testId: string, assignmentId?: number) => run(async () => go({ name: "attempt", id: (await api("start", { testId, assignmentId })).id }));
  const todo: Homework[] = data.homework.filter((h: Homework) => !h.status || h.status === "in_progress");
  const done: Homework[] = data.homework.filter((h: Homework) => h.status && h.status !== "in_progress");
  const [next, ...rest] = todo;
  const late = (h: Homework) => new Date(h.due_at) < new Date();
  return (
    <>
      <div className="row between wrap"><h1>Salom, {data.me.name.split(" ")[0]}!</h1>{data.streak > 1 && <span className="tag warn num"><Flame size={15} aria-hidden />{data.streak} kun ketma-ket</span>}</div>
      {!data.level && <section className="stack"><div className="tight"><h2>Darajangizni tanlang</h2><p className="small mute">Mashq va so&apos;zlar shunga qarab beriladi. Keyin Profil&apos;da o&apos;zgartirsa bo&apos;ladi.</p></div>
        <div className="list" aria-busy={busy}>{LEVELS.map((l) => <Item key={l} title={`${l}, ${LEVEL_INFO[l].name}`} sub={LEVEL_INFO[l].about} onClick={() => run(async () => { await api("level", { level: l }); await reload(); })} />)}</div></section>}
      {!data.groups.length && <Join onDone={reload} />}
      {next ? (
        <section className="hero">
          <div className="row"><SkillTile skill={next.skill} /><div className="tight"><span className="small mute">Uyga vazifa, {SKILL[next.skill]}</span><h2>{next.title}</h2></div></div>
          {next.note && <Steps note={next.note} />}
          <p className="small mute">{late(next) ? "Muddati o'tgan" : "Muddati"}: {when(next.due_at)}. Taxminan {next.minutes} daqiqa.</p>
          <button className="btn full" disabled={busy} onClick={() => start(next.test_id, next.id)}>{next.status ? "Davom ettirish" : "Boshlash"}</button>
        </section>
      ) : (
        <section className="hero">
          <div className="tight"><h2>Uyga vazifa yo&apos;q</h2><p className="mute">Bo&apos;sh vaqtda qo&apos;shimcha mashq ishlang.</p></div>
          <button className="btn full" onClick={() => tab("practice")}>Mashq tanlash</button>
        </section>
      )}
      <section className="stack"><h2>Bugungi reja</h2><div className="list">
        <PlanItem done={data.plan.words >= data.plan.wordsGoal} icon={<span className="tile" style={{ background: "var(--main)" }} aria-hidden><Languages size={20} /></span>} title="10 ta so'z" sub={`${data.plan.words}/${data.plan.wordsGoal} takrorlandi`} onClick={() => go({ name: "words" })} />
        {(data.plan.practiced || data.plan.test) && <PlanItem done={data.plan.practiced} icon={<SkillTile skill={data.plan.test?.skill ?? "reading"} />} title={data.plan.practiced ? "Bitta mashq" : data.plan.test.title}
          sub={data.plan.practiced ? "Bugun bajarildi" : `${SKILL[data.plan.test.skill as Skill]}, ${data.plan.test.minutes} daqiqa`} onClick={() => (data.plan.practiced ? tab("practice") : start(data.plan.test.id))} />}
        <PlanItem tag={data.rating.place ? `${data.rating.place}-o'rin` : "Ko'rish"} icon={<span className="tile" style={{ background: "var(--gold)", color: "#151b2c" }} aria-hidden><Trophy size={20} /></span>} title="Haftalik reyting"
          sub={data.rating.place ? `${data.rating.score} ta so'z, ${data.rating.total} ta o'quvchi ichida` : "60 soniyalik so'z o'yini"} onClick={() => go({ name: "rating" })} />
      </div></section>
      {rest.length > 0 && <section className="stack"><h2>Yana kutayotgan vazifalar</h2><div className="stack">{rest.map((h) => <HwRow key={h.id} note={h.note}>
        <Item skill={h.skill} title={h.title} sub={`Muddati: ${when(h.due_at)}`} right={late(h) ? <span className="tag bad">Kechikdi</span> : null} onClick={() => start(h.test_id, h.id)} /></HwRow>)}</div></section>}
      {data.open.length > 0 && <section className="stack"><h2>Tugallanmagan mashqlar</h2><div className="list">{data.open.map((a: { id: number; title: string; skill: Skill; test_id: string }) =>
        <Item key={a.id} skill={a.skill} title={a.title} sub="Davom ettirish" onClick={() => start(a.test_id)} />)}</div></section>}
      {done.length > 0 && <section className="stack"><h2>Topshirilgan vazifalar</h2><div className="stack">{done.slice(0, 10).map((h) => <HwRow key={h.id} note={h.note}>
        <Item skill={h.skill} title={h.title} right={<Score a={h} />} onClick={() => go({ name: "attempt", id: h.attempt_id })} /></HwRow>)}</div></section>}
    </>
  );
}

/** Vazifa va uning ostida ochiladigan ro'yxat: test topshirilgach ham qolgan ishlar ko'rinib turadi */
function HwRow({ note, children }: { note: string; children: React.ReactNode }) {
  const n = note ? steps(note).length : 0;
  return <div className="list">{children}{n > 0 && <details style={{ padding: "0 16px 14px" }}><summary className="small" style={{ padding: "8px 0" }}>{n > 1 ? `Vazifada ${n} ta ish bor` : "Izoh"}</summary><Steps note={note} bare /></details>}</div>;
}

function PlanItem({ done, tag = "Boshlash", icon, title, sub, onClick }: { done?: boolean; tag?: string; icon: React.ReactNode; title: string; sub: string; onClick(): void }) {
  return <button className="item" onClick={onClick}>{icon}<span className="tight grow"><h3>{title}</h3><span className="small mute">{sub}</span></span>{done ? <span className="tag good"><Check size={14} aria-hidden />Bajarildi</span> : <span className="tag num">{tag}</span>}</button>;
}

function Join({ onDone }: { onDone(): void }) {
  const [code, setCode] = useState("");
  const [busy, run] = useRun();
  const { toast } = useShell();
  return (
    <form className="card stack" onSubmit={(e) => { e.preventDefault(); void run(async () => { const g = await api("join", { code }); toast(`"${g.name}" guruhiga qo'shildingiz.`); onDone(); }); }}>
      <div className="tight"><h2>Guruhga qo&apos;shiling</h2><p className="small mute">O&apos;qituvchingiz yuborgan havolani bosing yoki guruh kodini shu yerga yozing.</p></div>
      <div className="row"><input aria-label="Guruh kodi" placeholder="Guruh kodi" autoCapitalize="characters" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} /><button className="btn" disabled={busy || !code.trim()}>Qo&apos;shilish</button></div>
    </form>
  );
}

interface TestRow { id: string; title: string; skill: Skill; cefr: Cefr; percent: number | null; level: string; minutes: number; source: string; questions: number; best: number | null; tries: number }
export function Practice() {
  const { go } = useShell();
  const { data, fallback } = useData<TestRow[]>("tests");
  const home = useData("home");
  const [picked, setLevel] = useKept<Cefr | undefined>("practice-level", undefined);
  const [skill, setSkill] = useKept<Skill | "all">("practice-skill", "all");
  const [busy, run] = useRun();
  if (!home.data) return home.fallback;
  const level: Cefr = picked ?? home.data.level ?? "A1";
  return (
    <>
      <div className="tight"><h1>Mashqlar</h1><p className="mute">Istagan testni tanlang. Qayta ishlash ham mumkin.</p></div>
      <div className="list">
        <Item title="So'zlar va o'yin" sub="Har unitni yodlang va 60 soniyada sinang" onClick={() => go({ name: "units" })} right={<Languages size={20} color="var(--main)" aria-hidden />} />
        <Item title="Haftalik reyting" sub="Bu hafta kim ko'p so'z topdi?" onClick={() => go({ name: "rating" })} right={<Trophy size={20} color="var(--main)" aria-hidden />} />
      </div>
      <LevelChips value={level} onChange={setLevel} />
      <div className="chips">{(["all", ...SKILL_LIST] as const).map((s) => <button key={s} className="chip" aria-pressed={skill === s} onClick={() => setSkill(s)}>{s === "all" ? "Hammasi" : SKILL[s]}</button>)}</div>
      {!data ? fallback : SKILL_LIST.filter((s) => skill === "all" || s === skill).map((s) => {
        const list = data.filter((t) => t.skill === s && t.cefr === level);
        return <section key={s} className="stack"><h2>{SKILL[s]}</h2>{list.length ? <div className="list" aria-busy={busy}>{list.map((t) =>
          <Item key={t.id} skill={t.skill} title={t.title} sub={[t.level, t.questions && s !== "writing" ? `${t.questions} savol` : "", `${t.minutes} daqiqa`].filter(Boolean).join(", ")}
            right={t.percent != null ? <span className="tag good num">{t.percent}%</span> : t.best != null ? <span className="tag good num">Band {t.best.toFixed(1)}</span> : t.tries ? <span className="tag warn">Tekshirilmoqda</span> : null}
            onClick={() => run(async () => go({ name: "attempt", id: (await api("start", { testId: t.id })).id }))} />)}</div> : <p className="card mute">Bu bo&apos;limda hali test yo&apos;q.</p>}</section>;
      })}
    </>
  );
}

export function StudentStats() {
  const { go } = useShell();
  const { data, fallback } = useData("home");
  return <><h1>Natijalar</h1>{data ? <Stats s={data.stats} target={data.target} onOpen={(id) => go({ name: "attempt", id })} /> : fallback}</>;
}

export function Profile() {
  const { data, fallback, reload } = useData("home");
  const [busy, run] = useRun();
  const { toast } = useShell();
  if (!data) return fallback;
  return (
    <>
      <div className="tight"><h1>{data.me.name}</h1><p className="mute">{data.groups.length ? `Guruh: ${data.groups.map((g: { name: string }) => g.name).join(", ")}` : "Hali guruhga qo'shilmagansiz"}</p></div>
      <label className="field">Darajangiz
        <select value={data.level ?? ""} disabled={busy} onChange={(e) => run(async () => { await api("level", { level: e.target.value }); await reload(); toast("Daraja saqlandi."); })}>
          <option value="" disabled>Tanlang</option>{LEVELS.map((l) => <option key={l} value={l}>{l}, {LEVEL_INFO[l].name}</option>)}
        </select></label>
      <label className="field">Maqsadingiz (IELTS band)
        <select value={data.target ?? ""} disabled={busy} onChange={(e) => run(async () => { await api("target", { band: Number(e.target.value) }); await reload(); toast("Maqsad saqlandi."); })}>
          <option value="" disabled>Tanlang</option>{[4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9].map((b) => <option key={b} value={b}>{b.toFixed(1)}</option>)}
        </select></label>
      <Join onDone={reload} />
      <p className="small mute">Telegram ID: {data.me.id}</p>
    </>
  );
}
