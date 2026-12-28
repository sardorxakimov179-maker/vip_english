"use client";
import { useState } from "react";
import { SKILL, SKILL_LIST, api, when } from "@/lib/client";
import type { Skill } from "@/lib/types";
import { Item, Score, SkillTile, Stats, useData, useRun, useShell } from "./ui";

interface Homework { id: number; test_id: string; due_at: string; note: string; title: string; skill: Skill; minutes: number; attempt_id: number | null; status: string | null; band: number; correct: number; total: number }

export function StudentHome() {
  const { go, tab } = useShell();
  const { data, fallback, reload } = useData("home");
  const [busy, run] = useRun();
  if (!data) return fallback;
  const start = (testId: string, assignmentId?: number) => run(async () => go({ name: "attempt", id: (await api("start", { testId, assignmentId })).id }));
  const todo: Homework[] = data.homework.filter((h: Homework) => !h.status || h.status === "in_progress");
  const done: Homework[] = data.homework.filter((h: Homework) => h.status && h.status !== "in_progress");
  const [next, ...rest] = todo;
  const late = (h: Homework) => new Date(h.due_at) < new Date();
  return (
    <>
      <h1>Salom, {data.me.name.split(" ")[0]}!</h1>
      {!data.groups.length && <Join onDone={reload} />}
      {next ? (
        <section className="hero">
          <div className="row"><SkillTile skill={next.skill} /><div className="tight"><span className="small mute">Uyga vazifa, {SKILL[next.skill]}</span><h2>{next.title}</h2></div></div>
          {next.note && <p className="pre">{next.note}</p>}
          <p className="small mute">{late(next) ? "Muddati o'tgan" : "Muddati"}: {when(next.due_at)}. Taxminan {next.minutes} daqiqa.</p>
          <button className="btn full" disabled={busy} onClick={() => start(next.test_id, next.id)}>{next.status ? "Davom ettirish" : "Boshlash"}</button>
        </section>
      ) : (
        <section className="hero">
          <div className="tight"><h2>Uyga vazifa yo&apos;q</h2><p className="mute">Bo&apos;sh vaqtda qo&apos;shimcha mashq ishlang.</p></div>
          <button className="btn full" onClick={() => tab("practice")}>Mashq tanlash</button>
        </section>
      )}
      {rest.length > 0 && <section className="stack"><h2>Yana kutayotgan vazifalar</h2><div className="list">{rest.map((h) =>
        <Item key={h.id} skill={h.skill} title={h.title} sub={`Muddati: ${when(h.due_at)}`} right={late(h) ? <span className="tag bad">Kechikdi</span> : null} onClick={() => start(h.test_id, h.id)} />)}</div></section>}
      {data.open.length > 0 && <section className="stack"><h2>Tugallanmagan mashqlar</h2><div className="list">{data.open.map((a: { id: number; title: string; skill: Skill; test_id: string }) =>
        <Item key={a.id} skill={a.skill} title={a.title} sub="Davom ettirish" onClick={() => start(a.test_id)} />)}</div></section>}
      {done.length > 0 && <section className="stack"><h2>Topshirilgan vazifalar</h2><div className="list">{done.slice(0, 10).map((h) =>
        <Item key={h.id} skill={h.skill} title={h.title} right={<Score a={h} />} onClick={() => go({ name: "attempt", id: h.attempt_id })} />)}</div></section>}
    </>
  );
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

interface TestRow { id: string; title: string; skill: Skill; level: string; minutes: number; source: string; questions: number; best: number | null; tries: number }
export function Practice() {
  const { go } = useShell();
  const { data, fallback } = useData<TestRow[]>("tests");
  const [skill, setSkill] = useState<Skill | "all">("all");
  const [busy, run] = useRun();
  return (
    <>
      <div className="tight"><h1>Mashqlar</h1><p className="mute">Istagan testni tanlang. Qayta ishlash ham mumkin.</p></div>
      <div className="chips">{(["all", ...SKILL_LIST] as const).map((s) => <button key={s} className="chip" aria-pressed={skill === s} onClick={() => setSkill(s)}>{s === "all" ? "Hammasi" : SKILL[s]}</button>)}</div>
      {!data ? fallback : SKILL_LIST.filter((s) => skill === "all" || s === skill).map((s) => {
        const list = data.filter((t) => t.skill === s);
        return <section key={s} className="stack"><h2>{SKILL[s]}</h2>{list.length ? <div className="list" aria-busy={busy}>{list.map((t) =>
          <Item key={t.id} skill={t.skill} title={t.title} sub={[t.level, t.questions && s !== "writing" ? `${t.questions} savol` : "", `${t.minutes} daqiqa`].filter(Boolean).join(", ")}
            right={t.best != null ? <span className="tag good num">Band {t.best.toFixed(1)}</span> : t.tries ? <span className="tag warn">Tekshirilmoqda</span> : null}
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
      <label className="field">Maqsadingiz (IELTS band)
        <select value={data.target ?? ""} disabled={busy} onChange={(e) => run(async () => { await api("target", { band: Number(e.target.value) }); await reload(); toast("Maqsad saqlandi."); })}>
          <option value="" disabled>Tanlang</option>{[4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9].map((b) => <option key={b} value={b}>{b.toFixed(1)}</option>)}
        </select></label>
      <Join onDone={reload} />
      <p className="small mute">Telegram ID: {data.me.id}</p>
    </>
  );
}
