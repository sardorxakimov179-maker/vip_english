"use client";
import { Check, Flame, Languages, Trophy } from "lucide-react";
import { useEffect, useState } from "react";
import { SKILL, SKILL_LIST, api, remember, tr, when } from "@/lib/client";
import { LEVELS, LEVEL_INFO, isLevel, type Cefr } from "@/lib/levels";
import type { Skill } from "@/lib/types";
import { LevelCard, Mascot, Meter, confetti, levelColor } from "./fx";
import { LangPick, Settings, ThemeButton, ThemePick } from "./settings";
import { Item, LevelChips, Score, SkillTile, Slide, Stats, Steps, setKept, steps, useData, useKept, useRefresh, useRun, useShell } from "./ui";

interface Homework { id: number; test_id: string; due_at: string; note: string; title: string; skill: Skill; minutes: number; attempt_id: number | null; status: string | null; band: number; correct: number; total: number }
const first = (name: string) => name.split(" ")[0];

/** Yangi daraja eslab qolinadi, Mashqlar va So'zlar ham shu darajadan ochiladi */
function noteLevel(userId: string | undefined, to: Cefr) {
  const old = remember(`vip-level-${userId}`, to);
  if (old !== to) { setKept("practice-level", to); setKept("units-level", to); }
  return old;
}
function useLevel(userId: string) {
  const { levelUp } = useShell();
  return async (to: Cefr, from?: Cefr | null) => { await api("level", { level: to }); noteLevel(userId, to); levelUp(to, from ?? undefined); };
}

/** Birinchi ekran: til, ko'rinish va daraja */
export function Welcome({ me, onDone }: { me: { id: string; name: string }; onDone(): Promise<void> }) {
  const change = useLevel(me.id), [busy, run] = useRun();
  return <>
    <div className="welcome"><Mascot size={128} /><div className="tight"><h1>{tr("Salom, {name}!", { name: first(me.name) })}</h1><p className="mute">{tr("VIP English'ga xush kelibsiz.")}</p></div></div>
    <div className="stack"><LangPick /><ThemePick /></div>
    <section className="stack"><div className="tight"><h2>{tr("Darajangizni tanlang")}</h2><p className="small mute">{tr("Mashq va so'zlar shunga qarab beriladi. Bilmasangiz, A1 ni tanlang, keyin Profil'da o'zgartirasiz.")}</p></div>
      <div className="list" aria-busy={busy}>{LEVELS.map((l) => <Item key={l} lead={<b className="lv" style={levelColor(l)}>{l}</b>} title={tr(LEVEL_INFO[l].name)} sub={tr(LEVEL_INFO[l].about)}
        onClick={() => run(async () => { await change(l); await onDone(); })} />)}</div></section>
  </>;
}

export function StudentHome() {
  const { go, tab, levelUp } = useShell();
  const { data, fallback, reload } = useData("home", {}, true);
  useRefresh(reload);
  const [busy, run] = useRun();
  const plan: boolean[] = data ? [data.plan.words >= data.plan.wordsGoal, ...(data.plan.practiced || data.plan.test ? [data.plan.practiced] : [])] : [];
  const did = plan.filter(Boolean).length, all = plan.length > 0 && did === plan.length, level: Cefr | undefined = data?.level, uid: string | undefined = data?.me.id;
  // Darajani o'qituvchi o'zgartirgan bo'lsa ham, o'quvchi buni animatsiya bilan ko'radi
  useEffect(() => { if (!level) return; const old = noteLevel(uid, level); if (old !== level && isLevel(old)) levelUp(level, old); }, [level, uid, levelUp]);
  // Kunlik reja tugaganda kuniga bir marta tabriklanadi
  useEffect(() => { if (all && remember(`vip-plan-${uid}`, new Date().toDateString()) !== new Date().toDateString()) confetti(); }, [all, uid]);
  if (!data) return fallback;
  const start = (testId: string, assignmentId?: number) => run(async () => go({ name: "attempt", id: (await api("start", { testId, assignmentId })).id }));
  const todo: Homework[] = data.homework.filter((h: Homework) => !h.status || h.status === "in_progress");
  const done: Homework[] = data.homework.filter((h: Homework) => h.status && h.status !== "in_progress");
  const [next, ...rest] = todo;
  const late = (h: Homework) => new Date(h.due_at) < new Date();
  return (
    <>
      <div className="row"><h1 className="grow">{tr("Salom, {name}!", { name: first(data.me.name) })}</h1>{data.streak > 1 && <span className="tag warn num" title={tr("{n} kun ketma-ket", { n: data.streak })}><Flame className="flame" size={16} aria-hidden />{tr("{n} kun", { n: data.streak })}</span>}<ThemeButton /></div>
      {!data.groups.length && <Join onDone={reload} />}
      {next ? (
        <section className="hero">
          <div className="row"><SkillTile skill={next.skill} /><div className="tight"><span className="small mute">{tr("Uyga vazifa, {skill}", { skill: SKILL[next.skill] })}</span><h2>{next.title}</h2></div></div>
          {next.note && <Steps note={next.note} />}
          <p className="small mute">{tr(late(next) ? "Muddati o'tgan: {due}. Taxminan {n} daqiqa." : "Muddati: {due}. Taxminan {n} daqiqa.", { due: when(next.due_at), n: next.minutes })}</p>
          <button className="btn full" disabled={busy} onClick={() => start(next.test_id, next.id)}>{next.status ? tr("Davom ettirish") : tr("Boshlash")}</button>
        </section>
      ) : (
        <section className="hero">
          <div className="tight"><h2>{tr("Uyga vazifa yo'q")}</h2><p className="mute">{tr("Bo'sh vaqtda qo'shimcha mashq ishlang.")}</p></div>
          <button className="btn full" onClick={() => tab("practice")}>{tr("Mashq tanlash")}</button>
        </section>
      )}
      <section className="stack"><div className="row between"><h2>{tr("Bugungi reja")}</h2><span className={`tag num${all ? " good" : ""}`}>{all ? tr("Bajarildi") : `${did}/${plan.length}`}</span></div>
        <Meter value={(did / plan.length) * 100} color={all ? "var(--good)" : undefined} />
        <div className="list">
          <PlanItem done={plan[0]} icon={<span className="tile" style={{ background: "var(--main)" }} aria-hidden><Languages size={20} /></span>} title={tr("{n} ta so'z", { n: data.plan.wordsGoal })} sub={tr("{n}/{total} takrorlandi", { n: data.plan.words, total: data.plan.wordsGoal })} onClick={() => go({ name: "words" })} />
          {plan.length > 1 && <PlanItem done={data.plan.practiced} icon={<SkillTile skill={data.plan.test?.skill ?? "reading"} />} title={data.plan.practiced ? tr("Bitta mashq") : data.plan.test.title}
            sub={data.plan.practiced ? tr("Bugun bajarildi") : `${SKILL[data.plan.test.skill as Skill]}, ${tr("{n} daqiqa", { n: data.plan.test.minutes })}`} onClick={() => (data.plan.practiced ? tab("practice") : start(data.plan.test.id))} />}
          <PlanItem tag={data.rating.place ? tr("{place}-o'rin", { place: data.rating.place }) : tr("Ko'rish")} icon={<span className="tile" style={{ background: "var(--gold)", color: "#151b2c" }} aria-hidden><Trophy size={20} /></span>} title={tr("Haftalik reyting")}
            sub={data.rating.place ? tr("{n} ta so'z, {total} ta o'quvchi ichida", { n: data.rating.score, total: data.rating.total }) : tr("60 soniyalik so'z o'yini")} onClick={() => go({ name: "rating" })} />
        </div></section>
      {rest.length > 0 && <section className="stack"><h2>{tr("Yana kutayotgan vazifalar")}</h2><div className="stack">{rest.map((h) => <HwRow key={h.id} note={h.note}>
        <Item skill={h.skill} title={h.title} sub={tr("Muddati: {due}", { due: when(h.due_at) })} right={late(h) ? <span className="tag bad">{tr("Kechikdi")}</span> : null} onClick={() => start(h.test_id, h.id)} /></HwRow>)}</div></section>}
      {data.open.length > 0 && <section className="stack"><h2>{tr("Tugallanmagan mashqlar")}</h2><div className="list">{data.open.map((a: { id: number; title: string; skill: Skill; test_id: string }) =>
        <Item key={a.id} skill={a.skill} title={a.title} sub={tr("Davom ettirish")} onClick={() => start(a.test_id)} />)}</div></section>}
      {done.length > 0 && <section className="stack"><h2>{tr("Topshirilgan vazifalar")}</h2><div className="stack">{done.slice(0, 10).map((h) => <HwRow key={h.id} note={h.note}>
        <Item skill={h.skill} title={h.title} right={<Score a={h} />} onClick={() => go({ name: "attempt", id: h.attempt_id })} /></HwRow>)}</div></section>}
    </>
  );
}

/** Vazifa va uning ostida ochiladigan ro'yxat: test topshirilgach ham qolgan ishlar ko'rinib turadi */
function HwRow({ note, children }: { note: string; children: React.ReactNode }) {
  const n = note ? steps(note).length : 0;
  return <div className="list">{children}{n > 0 && <details style={{ padding: "0 16px 14px" }}><summary className="small" style={{ padding: "8px 0" }}>{n > 1 ? tr("Vazifada {n} ta ish bor", { n }) : tr("Izoh")}</summary><Steps note={note} bare /></details>}</div>;
}

function PlanItem({ done, tag = tr("Boshlash"), icon, title, sub, onClick }: { done?: boolean; tag?: string; icon: React.ReactNode; title: string; sub: string; onClick(): void }) {
  return <button className="item" onClick={onClick}>{icon}<span className="tight grow"><h3>{title}</h3><span className="small mute">{sub}</span></span>{done ? <span className="tag good pop"><Check size={14} aria-hidden />{tr("Bajarildi")}</span> : <span className="tag num">{tag}</span>}</button>;
}

function Join({ onDone }: { onDone(): void }) {
  const [code, setCode] = useState("");
  const [busy, run] = useRun();
  const { toast } = useShell();
  return (
    <form className="card stack" onSubmit={(e) => { e.preventDefault(); void run(async () => { const g = await api("join", { code }); toast(tr("“{group}” guruhiga qo'shildingiz.", { group: g.name })); onDone(); }); }}>
      <div className="tight"><h2>{tr("Guruhga qo'shiling")}</h2><p className="small mute">{tr("O'qituvchingiz yuborgan havolani bosing yoki guruh kodini shu yerga yozing.")}</p></div>
      <div className="row"><input aria-label={tr("Guruh kodi")} placeholder={tr("Guruh kodi")} autoCapitalize="characters" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} /><button className="btn" disabled={busy || !code.trim()}>{tr("Qo'shilish")}</button></div>
    </form>
  );
}

interface TestRow { id: string; title: string; skill: Skill; cefr: Cefr; percent: number | null; level: string; minutes: number; source: string; questions: number; best: number | null; tries: number }
/** Ko'rilayotgan daraja o'quvchinikimi. Boshqa daraja bo'lsa, shu yerning o'zida unga o'tadi. */
export function OwnLevel({ level, own, userId, onDone }: { level: Cefr; own?: Cefr | null; userId: string; onDone(): Promise<unknown> }) {
  const change = useLevel(userId), [busy, run] = useRun();
  return level === own ? <span className="tag">{tr("Darajangiz")}</span>
    : <button className="btn sm" disabled={busy} aria-label={tr("{level} darajasiga o'tish", { level })} onClick={() => run(async () => { await change(level, own); await onDone(); })}>{tr("O'tish")}</button>;
}

export function Practice() {
  const { go } = useShell();
  const { data, fallback } = useData<TestRow[]>("tests", {}, true);
  const home = useData("home", {}, true);
  const [picked, setLevel] = useKept<Cefr | undefined>("practice-level", undefined);
  const [skill, setSkill] = useKept<Skill | "all">("practice-skill", "all");
  const [busy, run] = useRun();
  if (!home.data) return home.fallback;
  const level: Cefr = picked ?? home.data.level ?? "A1", kinds = ["all", ...SKILL_LIST] as const;
  const mine = data?.filter((t) => t.cefr === level) ?? [], did = mine.filter((t) => t.tries).length;
  return (
    <>
      <div className="tight"><h1>{tr("Mashqlar")}</h1><p className="mute">{tr("Istagan testni tanlang. Qayta ishlash ham mumkin.")}</p></div>
      <div className="pair">
        <button className="card" onClick={() => go({ name: "units" })}><span className="tile" style={{ background: "var(--main)" }} aria-hidden><Languages size={20} /></span><h3>{tr("So'zlar va o'yin")}</h3></button>
        <button className="card" onClick={() => go({ name: "rating" })}><span className="tile" style={{ background: "var(--gold)", color: "#151b2c" }} aria-hidden><Trophy size={20} /></span><h3>{tr("Haftalik reyting")}</h3></button>
      </div>
      <div className="stack"><LevelChips value={level} onChange={setLevel} />
        <LevelCard level={level} value={mine.length ? (did / mine.length) * 100 : 0} note={tr("{n}/{total} test ishlangan", { n: did, total: mine.length })}><OwnLevel level={level} own={home.data.level} userId={home.data.me.id} onDone={home.reload} /></LevelCard>
        <div className="chips">{kinds.map((s) => <button key={s} className="chip" aria-pressed={skill === s} onClick={() => setSkill(s)}>{s === "all" ? tr("Hammasi") : SKILL[s]}</button>)}</div></div>
      <Slide at={LEVELS.indexOf(level) * 10 + kinds.indexOf(skill)}>{!data ? fallback : SKILL_LIST.filter((s) => skill === "all" || s === skill).map((s) => {
        const list = mine.filter((t) => t.skill === s);
        return <section key={s} className="stack"><h2>{SKILL[s]}</h2>{list.length ? <div className="list" aria-busy={busy}>{list.map((t) =>
          <Item key={t.id} skill={t.skill} title={t.title} sub={[tr(t.level), t.questions && s !== "writing" ? tr("{n} savol", { n: t.questions }) : "", tr("{n} daqiqa", { n: t.minutes })].filter(Boolean).join(", ")}
            right={t.percent != null ? <span className="tag good num">{t.percent}%</span> : t.best != null ? <span className="tag good num">Band {t.best.toFixed(1)}</span> : t.tries ? <span className="tag warn">{tr("Tekshirilmoqda")}</span> : null}
            onClick={() => run(async () => go({ name: "attempt", id: (await api("start", { testId: t.id })).id }))} />)}</div> : <p className="card mute">{tr("Bu bo'limda hali test yo'q.")}</p>}</section>;
      })}</Slide>
    </>
  );
}

export function StudentStats() {
  const { go } = useShell();
  const { data, fallback } = useData("home", {}, true);
  return <><h1>{tr("Natijalar")}</h1>{data ? <Stats s={data.stats} target={data.target} onOpen={(id) => go({ name: "attempt", id })} /> : fallback}</>;
}

export function Profile() {
  const { data, fallback, reload } = useData("home", {}, true);
  const change = useLevel(data?.me.id), [busy, run] = useRun();
  const { toast } = useShell();
  if (!data) return fallback;
  return (
    <>
      <div className="tight"><h1>{data.me.name}</h1><p className="mute">{data.groups.length ? tr("Guruh: {names}", { names: data.groups.map((g: { name: string }) => g.name).join(", ") }) : tr("Hali guruhga qo'shilmagansiz")}</p></div>
      <Settings />
      <label className="field">{tr("Darajangiz")}
        <select value={data.level ?? ""} disabled={busy} onChange={(e) => run(async () => { await change(e.target.value as Cefr, data.level); await reload(); })}>
          <option value="" disabled>{tr("Tanlang")}</option>{LEVELS.map((l) => <option key={l} value={l}>{l}, {tr(LEVEL_INFO[l].name)}</option>)}
        </select></label>
      <label className="field">{tr("Maqsadingiz (IELTS band)")}
        <select value={data.target ?? ""} disabled={busy} onChange={(e) => run(async () => { await api("target", { band: Number(e.target.value) }); await reload(); toast(tr("Maqsad saqlandi.")); })}>
          <option value="" disabled>{tr("Tanlang")}</option>{[4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9].map((b) => <option key={b} value={b}>{b.toFixed(1)}</option>)}
        </select></label>
      <Join onDone={reload} />
      <p className="small mute">{tr("Telegram ID: {id}", { id: data.me.id })}</p>
    </>
  );
}
