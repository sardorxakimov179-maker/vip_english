"use client";
import { Archive, ArchiveRestore, Check, Copy, EllipsisVertical, Eye, EyeOff, Pencil, Plus, RotateCcw, Send, Share2, Trash2, Trophy } from "lucide-react";
import { useRef, useState } from "react";
import { SKILL, SKILL_LIST, api, copy, duration, openLink, share, tr, upload, usePrefs, when } from "@/lib/client";
import { courseId, isFinal } from "@/lib/course-id";
import { key } from "@/lib/i18n";
import names from "@/content/names.json";
import { LEVELS, LEVEL_INFO, type Cefr } from "@/lib/levels";
import { isAuto, type AiReport, type Integrity, type Question, type Skill, type Test } from "@/lib/types";
import { Player } from "./attempt";
import { Meter } from "./fx";
import type { LessonData } from "./lesson";
import { Settings, ThemeButton } from "./settings";
import { UnitList, UnitMenu, type UnitRow } from "./units";
import { Confirm, FreeAi, HoldItem, IntegrityTag, Item, LevelChips, Menu, Score, Seg, Sheet, Slide, Stats, Steps, Unsaved, useData, useKept, useRefresh, useRun, useShell, type Act } from "./ui";

/** Vazifa bitta o'quvchiga berilayotgan bo'lsa, o'sha o'quvchi */
export interface Pupil { id: string; name: string; level?: Cefr }

const AiLeft = ({ ai }: { ai: { ready: boolean; limit: number; used: number } }) => ai.ready
  ? <span className={`tag num${ai.used >= ai.limit ? " bad" : ""}`}>{tr("AI: bugun {n}/{limit} qoldi", { n: Math.max(0, ai.limit - ai.used), limit: ai.limit })}</span> : <span className="tag warn">{tr("AI ulanmagan")}</span>;

interface Hw { id: number; title: string; skill: Skill; target: string; total: number; done: number; due_at: string }
export function TeacherHome() {
  const { go, tab } = useShell();
  const { data, fallback, reload } = useData("home", {}, true);
  useRefresh(reload);
  if (!data) return fallback;
  const live: Hw[] = data.homework.filter((h: Hw) => new Date(h.due_at) > new Date()), past: Hw[] = data.homework.filter((h: Hw) => new Date(h.due_at) <= new Date());
  const rows = (l: Hw[]) => <div className="list">{l.map((h) => <Item key={h.id} skill={h.skill} title={h.title} sub={`${h.target}, ${when(h.due_at)}`} right={<span className={`tag num${h.done >= h.total ? " good" : ""}`}>{h.done}/{h.total}</span>} onClick={() => go({ name: "assignment", id: h.id })} />)}</div>;
  return (
    <>
      <div className="row"><div className="tight grow" style={{ alignItems: "flex-start" }}><h1>{tr("Salom, {name}!", { name: data.me.name.split(" ")[0] })}</h1><AiLeft ai={data.ai} /></div><ThemeButton /></div>
      {!data.groups.length ? <section className="hero"><div className="tight"><h2>{tr("Birinchi guruhni oching")}</h2><p className="mute">{tr("Keyin taklif havolasini o'quvchilarga yuborasiz.")}</p></div><button className="btn full" onClick={() => tab("groups")}>{tr("Guruh ochish")}</button></section>
        : <section className="hero"><div className="tight"><h2>{data.queue.length ? tr("{n} ta ish tekshirishni kutmoqda", { n: data.queue.length }) : tr("Hamma ishlar tekshirilgan")}</h2><p className="mute">{tr("Yangi uyga vazifa berish uchun test tanlang.")}</p></div><button className="btn full" onClick={() => tab("tests")}>{tr("Uyga vazifa berish")}</button></section>}
      {data.queue.length > 0 && <section className="stack"><h2>{tr("Tekshirish kerak")}</h2><div className="list">{data.queue.map((a: { id: number; skill: Skill; student: string; title: string; integrity: Integrity | null }) =>
        <Item key={a.id} skill={a.skill} title={a.student} sub={a.title} right={<IntegrityTag i={a.integrity} />} onClick={() => go({ name: "attempt", id: a.id })} />)}</div></section>}
      <section className="stack"><h2>{tr("Faol uyga vazifalar")}</h2>{live.length ? rows([...live].reverse()) : <p className="card mute">{tr("Hozir faol uyga vazifa yo'q.")}</p>}</section>
      {past.length > 0 && <section className="stack"><h2>{tr("Muddati tugaganlar")}</h2>{rows(past)}</section>}
    </>
  );
}

export function Assignment({ id }: { id: number }) {
  const { go, back, toast } = useShell();
  const { data, fallback, reload } = useData("assignment", { id }, true);
  useRefresh(reload);
  const [del, setDel] = useState(false);
  if (!data) return fallback;
  return (
    <>
      <div className="tight"><h1>{tr(data.title)}</h1><p className="mute">{data.target}. {tr("Muddati: {due}", { due: when(data.due_at) })}</p></div>
      {data.note && <section className="card"><Steps note={data.note} /></section>}
      <section className="stack"><h2>{tr("O'quvchilar")}</h2>{data.students.length ? <div className="list">{data.students.map((s: { id: string; name: string; attempt_id: number; status: string; seconds: number; late: boolean; band: number; correct: number; total: number; integrity: Integrity | null }) =>
        <Item key={s.id} title={s.name} sub={s.status ? tr(s.late ? "{time} ishlagan, kechikib topshirgan" : "{time} ishlagan", { time: duration(s.seconds) }) : tr("Boshlamagan")}
          right={s.status === "in_progress" ? <span className="tag">{tr("Ishlayapti")}</span> : s.status ? <span className="tags">{s.integrity?.level !== "ok" && <IntegrityTag i={s.integrity} />}<Score a={s} /></span> : <span className="tag bad">{tr("Bajarmagan")}</span>}
          onClick={s.attempt_id ? () => go({ name: "attempt", id: s.attempt_id }) : undefined} />)}</div> : <p className="card mute">{tr("Guruhda hali o'quvchi yo'q.")}</p>}</section>
      <button className="btn danger full" onClick={() => setDel(true)}>{tr("Uyga vazifani bekor qilish")}</button>
      {del && <Confirm title={tr("Vazifani bekor qilasizmi?")} text={tr("U o'quvchilar ro'yxatidan yo'qoladi. Topshirilgan ishlarning natijasi saqlanadi, boshlanib topshirilmaganlari o'chadi.")} action={tr("Bekor qilish")} onClose={() => setDel(false)}
        onYes={async () => { await api("assignmentDelete", { id }); toast(tr("Vazifa bekor qilindi.")); back(); }} />}
    </>
  );
}

/* ---------- testlar ---------- */

interface Row { id: string; title: string; skill: Skill; cefr: Cefr; level: string; minutes: number; source: string; status: string; archived: boolean; edited: boolean }

/** Test ustidagi amallar: ro'yxatda bosib turilganda yoki uch nuqta bosilganda chiqadi. `editing`: test ochiq turibdi. */
function TestMenu({ t, editing, dirty, forStudent, reload, onReset = reload, onGone = reload, onClose }: {
  t: Pick<Row, "id" | "title" | "source" | "status"> & { archived?: boolean; edited?: boolean }; editing?: boolean; dirty?: boolean; forStudent?: Pupil;
  reload(): Promise<void>; onReset?(): Promise<void>; onGone?(): unknown; onClose(): void;
}) {
  const { go, toast } = useShell();
  const [next, setNext] = useState<"assign" | "delete" | "reset">();
  const seed = t.source === "seed", hidden = t.status === "hidden";
  const ask = (x: typeof next) => () => { setNext(x); return false; };
  if (next === "assign") return <AssignSheet testId={t.id} forStudent={forStudent} onClose={onClose} />;
  if (next === "delete") return <Confirm title={tr("Testni o'chirasizmi?")} action={tr("O'chirish")} onClose={onClose}
    text={`${tr("Test ro'yxatlardan yo'qoladi, u bilan berilgan vazifalar bekor bo'ladi. Topshirilgan ishlarning natijasi saqlanadi.")} ${seed ? tr("Ilova bilan kelgan testni keyin Arxiv'dan qaytarish mumkin.") : tr("Testning o'zini qaytarib bo'lmaydi.")}`}
    onYes={async () => { await api("testDelete", { id: t.id }); await onGone(); toast(tr("Test o'chirildi.")); }} />;
  if (next === "reset") return <Confirm title={tr("Asl holiga qaytarasizmi?")} text={tr("Siz kiritgan o'zgarishlar o'chadi, test ilova bilan kelgan holiga qaytadi.")} action={tr("Qaytarish")} onClose={onClose}
    onYes={async () => { await api("testReset", { id: t.id }); await onReset(); toast(tr("Test asl holiga qaytdi.")); }} />;
  const acts: Act[] = [], exam = !!courseId(t.id)?.exam; // imtihon savollari haftalik mashqlardan yig'iladi, tahrirlanmaydi
  if (!editing && !exam) acts.push({ icon: Pencil, label: tr("Tahrirlash"), sub: tr("Nomi, savollari va javoblarini o'zgartirish"), run: () => go({ name: "editor", id: t.id, edit: true, forStudent }) });
  if (t.status === "published" && !t.archived && !dirty) acts.push({ icon: Send, label: tr("Uyga vazifa qilib berish"), run: ask("assign") });
  if (!dirty && !exam) acts.push({ icon: Copy, label: tr("Nusxa olish"), sub: tr("Shunga o'xshash yangi test tuzish uchun"), run: async () => { const r = await api("testCopy", { id: t.id }); go({ name: "editor", id: r.id }); toast(tr("Nusxa ochildi. O'zgartirib, tasdiqlang.")); } });
  if (t.status !== "draft" && !t.archived) acts.push({ icon: hidden ? Eye : EyeOff, label: hidden ? tr("O'quvchilarga ochish") : tr("O'quvchilardan berkitish"), sub: hidden ? tr("Mashqlar bo'limida yana ko'rinadi") : tr("Sizda qoladi, o'quvchilar ko'rmaydi"),
    run: async () => { await api("testHide", { id: t.id, hide: !hidden }); await reload(); toast(hidden ? tr("Test o'quvchilarga ochildi.") : tr("Test o'quvchilardan berkitildi.")); } });
  acts.push(t.archived ? { icon: ArchiveRestore, label: tr("Arxivdan chiqarish"), run: async () => { await api("testArchive", { id: t.id, on: false }); await reload(); toast(tr("Test ro'yxatga qaytdi.")); } }
    : { icon: Archive, label: tr("Arxivga olish"), sub: tr("Ro'yxatdan olinadi, istalgan payt qaytarasiz"), run: async () => { await api("testArchive", { id: t.id, on: true }); await onGone(); toast(tr("Test arxivga olindi.")); } });
  if (seed && t.edited) acts.push({ icon: RotateCcw, label: tr("Asl holiga qaytarish"), run: ask("reset") });
  acts.push({ icon: Trash2, label: tr("O'chirish"), danger: true, run: ask("delete") });
  return <Menu title={tr(t.title)} acts={acts} onClose={onClose} />;
}
const TestTag = ({ t }: { t: Row }) => t.status === "draft" ? <span className="tag warn">{tr("Qoralama")}</span> : t.status === "hidden" ? <span className="tag">{tr("Berkitilgan")}</span>
  : t.edited ? <span className="tag">{tr("O'zgartirilgan")}</span> : t.source === "seed" ? null : <span className="tag">{tr("O'zingizniki")}</span>;

export function Tests({ forStudent }: { forStudent?: Pupil }) {
  const { go } = useShell();
  const { data, fallback, reload } = useData<Row[]>("tests", {}, true);
  const [skill, setSkill] = useKept<Skill | "all">("tests-skill", "all"), [what, setWhat] = useKept<"tests" | "words">("tests-what", "tests");
  const [level, setLevel] = useKept<Cefr>(forStudent ? `level-${forStudent.id}` : "tests-level", forStudent?.level ?? "A1");
  const [menu, setMenu] = useState<Row>();
  const list = data?.filter((t) => !t.archived && t.cefr === level && (skill === "all" || t.skill === skill) && (!forStudent || t.status === "published"));
  const words = what === "words" && !forStudent;
  // Avval o'qituvchining testlari, keyin dastur haftalarga bo'lingan holda
  const own = list?.filter((t) => !courseId(t.id)) ?? [];
  const weeks = [...Array.from({ length: names.weeks[level].length }, (_, i) => i + 1), null].map((n) => ({ n, rows: list?.filter((t) => { const c = courseId(t.id); return !!c && c.week === n; }) ?? [] })).filter((w) => w.rows.length);
  const row = (t: Row) => {
    const n = courseId(t.id)?.week, p = { skill: t.skill, title: t.title, sub: [n && skill !== "all" ? tr("{n}-hafta", { n }) : "", t.level && tr(t.level), SKILL[t.skill], tr("{n} daqiqa", { n: t.minutes })].filter(Boolean).join(", "), onClick: () => go({ name: "editor", id: t.id, forStudent }) };
    return forStudent ? <Item key={t.id} {...p} /> : <HoldItem key={t.id} {...p} right={<TestTag t={t} />} onMenu={() => setMenu(t)} />;
  };
  return (
    <>
      <div className="row between"><div className="tight"><h1>{forStudent ? tr("{name} uchun vazifa", { name: forStudent.name }) : tr("Testlar")}</h1>{forStudent && <p className="mute">{tr("Testni tanlang, keyin muddatini belgilaysiz.")}</p>}</div>
        {!words && <button className="btn sm" style={{ flex: "none" }} onClick={() => go({ name: "newTest", forStudent })}><Plus size={18} aria-hidden />{tr("Yangi test")}</button>}</div>
      {!forStudent && <Seg label={tr("Bo'lim")} value={what} onChange={setWhat} options={[["tests", tr("Testlar")], ["words", tr("So'zlar")]]} />}
      {words ? <UnitList /> : <>
      <LevelChips value={level} onChange={setLevel} />
      <div className="chips">{(["all", ...SKILL_LIST] as const).map((s) => <button key={s} className="chip" aria-pressed={skill === s} onClick={() => setSkill(s)}>{s === "all" ? tr("Hammasi") : SKILL[s]}</button>)}</div>
      <Slide at={LEVELS.indexOf(level) * 10 + (["all", ...SKILL_LIST] as string[]).indexOf(skill)}>{!list ? fallback : list.length ? <>
        {own.length > 0 && <div className="list">{own.map(row)}</div>}
        {weeks.length > 0 && <section className="stack"><div className="tight"><h2>{tr("12 haftalik dastur")}</h2><p className="small mute">{tr("O'quvchilar bu ishlarni hafta tartibida o'zlari bajaradi. Istaganingizni uyga vazifa qilib ham berasiz.")}</p></div>
          {skill === "all" ? weeks.map((w) => <details key={w.n ?? "exam"} className="card fold"><summary>{w.n ? tr("{n}-hafta. {title}", { n: w.n, title: tr(names.weeks[level][w.n - 1]) }) : tr("{level} imtihoni", { level })}</summary><div className="list">{w.rows.map(row)}</div></details>)
            : <div className="list">{weeks.flatMap((w) => w.rows.map(row))}</div>}</section>}
      </> : <p className="card mute">{tr("Bu bo'limda test yo'q.")}</p>}</Slide>
      {menu && <TestMenu t={menu} reload={reload} onClose={() => setMenu(undefined)} />}</>}
      {!forStudent && <><p className="small mute">{tr(words ? "Tahrirlash, berkitish, arxiv yoki o'chirish uchun unitni bosib turing yoki yonidagi uch nuqtani bosing." : "Tahrirlash, berkitish, arxiv yoki o'chirish uchun testni bosib turing yoki yonidagi uch nuqtani bosing.")}</p>
        <div className="list"><Item title={tr("Arxiv")} sub={tr("Arxivga olingan va o'chirilgan mashqlar")} onClick={() => go({ name: "archive" })} /><Item title={tr("Qo'llanma")} sub={tr("Test va so'z qo'shish, yangilash")} onClick={() => go({ name: "guide" })} /></div></>}
    </>
  );
}

/** Arxivga olingan test va unitlar, o'chirilgan tayyor mashqlarni qaytarish */
export function ArchivePage() {
  const { toast } = useShell();
  const { data, fallback, reload } = useData<{ tests: Row[]; units: UnitRow[]; deleted: number }>("archive", {}, true);
  const [test, setTest] = useState<Row>(), [unit, setUnit] = useState<UnitRow>();
  const [busy, run] = useRun();
  if (!data) return fallback;
  return <>
    <div className="tight"><h1>{tr("Arxiv")}</h1><p className="mute">{tr("Bu yerdagi mashqlarni o'quvchilar ko'rmaydi. Avval berilgan vazifalar va natijalar joyida qoladi.")}</p></div>
    {!data.tests.length && !data.units.length && <p className="card mute">{tr("Arxiv bo'sh. Testlar bo'limida mashqni bosib turing va Arxivga olish'ni tanlang.")}</p>}
    {data.tests.length > 0 && <section className="stack"><h2>{tr("Testlar")}</h2><div className="list">{data.tests.map((t) => <HoldItem key={t.id} skill={t.skill} title={t.title} sub={`${SKILL[t.skill]}, ${t.cefr}`} onClick={() => setTest(t)} onMenu={() => setTest(t)} />)}</div></section>}
    {data.units.length > 0 && <section className="stack"><h2>{tr("So'z unitlari")}</h2><div className="list">{data.units.map((u) => <HoldItem key={u.id} title={tr(u.title)} sub={`${u.level}, ${tr("{n} ta so'z", { n: u.count })}`} onClick={() => setUnit(u)} onMenu={() => setUnit(u)} />)}</div></section>}
    {data.deleted > 0 && <section className="card stack"><div className="tight"><h2>{tr("O'chirilgan tayyor mashqlar")}</h2><p className="small mute">{tr("Ilova bilan kelgan {n} ta mashqni o'chirgansiz. Ularni ro'yxatga qaytarish mumkin.", { n: data.deleted })}</p></div>
      <button className="btn soft full" disabled={busy} onClick={() => run(async () => { await api("restore"); await reload(); toast(tr("O'chirilgan tayyor mashqlar qaytdi.")); })}><RotateCcw size={18} aria-hidden />{tr("Hammasini qaytarish")}</button></section>}
    {test && <TestMenu t={test} reload={reload} onClose={() => setTest(undefined)} />}
    {unit && <UnitMenu u={unit} reload={reload} onClose={() => setUnit(undefined)} />}
  </>;
}

type Mode = "topic" | "import" | "mistakes" | "blank";
export function NewTest({ forStudent }: { forStudent?: Pupil }) {
  const { go, back } = useShell();
  const { data, fallback } = useData("home", {}, true);
  const [picked, setMode] = useState<Mode>();
  const [skill, setSkill] = useState<Skill>("reading");
  const [text, setText] = useState(""), [title, setTitle] = useState("");
  const [level, setLevel] = useKept<Cefr>(forStudent ? `level-${forStudent.id}` : "tests-level", forStudent?.level ?? "B1");
  const [busy, run] = useRun();
  if (!data) return fallback;
  const ready: boolean = data.ai.ready, mode = picked ?? (ready ? (forStudent ? "mistakes" : "topic") : "blank"), noAi = mode !== "blank" && !ready;
  const modes: [Mode, string][] = [["topic", tr("Mavzudan AI tuzadi")], ["import", tr("O'z testim matni")], ["blank", tr("Qo'lda yozaman")]];
  if (forStudent && ready) modes.unshift(["mistakes", tr("Xatolaridan AI tuzadi")]);
  const create = () => run(async () => {
    const r = mode === "blank" ? await api("testSave", { title, skill, cefr: level, minutes: skill === "writing" ? 40 : 15, content: skill === "writing" ? { prompt: "" } : { questions: [] } })
      : await api("aiTest", { skill, mode, text, level, studentId: forStudent?.id });
    back(); go({ name: "editor", id: r.id, forStudent });
  });
  return (
    <>
      <div className="row between wrap"><h1>{forStudent ? tr("{name} uchun test", { name: forStudent.name }) : tr("Yangi test")}</h1><AiLeft ai={data.ai} /></div>
      <div className="chips wrap">{modes.map(([m, l]) => <button key={m} className="chip" aria-pressed={mode === m} onClick={() => { setMode(m); if (m !== "blank" && skill === "listening") setSkill("reading"); }}>{l}</button>)}</div>
      {mode === "mistakes" && <p className="mute">{tr("AI o'quvchining oxirgi xatolarini ko'rib, shularni mashq qildiradigan test tuzadi.")}</p>}
      <form className="stack" style={{ gap: 18 }} onSubmit={(e) => { e.preventDefault(); void create(); }}>
        <label className="field">{tr("Skill")}<select value={skill} onChange={(e) => setSkill(e.target.value as Skill)}>{SKILL_LIST.filter((s) => mode === "blank" || s !== "listening").map((s) => <option key={s} value={s}>{SKILL[s]}</option>)}</select>
          {mode !== "blank" && <small>{tr("Listening uchun audio kerak, uni “Qo'lda yozaman” bo'limida yarating.")}</small>}</label>
        {mode === "blank" && <label className="field">{tr("Test nomi")}<input required value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} /></label>}
        {(mode === "topic" || mode === "import") && <label className="field">{mode === "topic" ? tr("Mavzu") : tr("Test matni")}
          <textarea required rows={mode === "topic" ? 3 : 10} maxLength={15000} value={text} onChange={(e) => setText(e.target.value)} placeholder={mode === "topic" ? tr("Masalan: climate change, ko'proq True/False/Not Given") : tr("Matn, savollar va javoblarni shu yerga qo'ying")} />
          {mode === "import" && <small>{tr("Faqat o'zingiz yaratgan yoki foydalanishga ruxsatingiz bor testlarni qo'ying.")}</small>}</label>}
        <label className="field">{tr("Daraja")}<select value={level} onChange={(e) => setLevel(e.target.value as Cefr)}>{LEVELS.map((l) => <option key={l} value={l}>{l}, {tr(LEVEL_INFO[l].name)}</option>)}</select></label>
        {noAi && <p className="note warn">{tr("AI hali ulanmagan. Hozircha “Qo'lda yozaman” bo'limidan foydalaning.")}</p>}
        <button className="btn full" disabled={busy || noAi}>{busy && mode !== "blank" ? tr("AI tuzmoqda, bir daqiqagacha vaqt oladi…") : mode === "blank" ? tr("Davom etish") : tr("Test tuzish")}</button>
      </form>
      <Unsaved when={text.trim().length > 0} />
    </>
  );
}

export function Editor({ id, edit, forStudent }: { id: string; edit?: boolean; forStudent?: Pupil }) {
  const { data, fallback, reload } = useData<Test>("test", { id });
  const [version, setVersion] = useState(0);
  if (!data) return fallback;
  const p = { t: data, forStudent, reload };
  return data.source === "seed" && (!edit || courseId(data.id)?.exam) ? <SeedView {...p} /> : <EditForm key={version} {...p} onReset={async () => { await reload(); setVersion((v) => v + 1); }} />;
}
interface EditorProps { t: Test; forStudent?: Pupil; reload(): Promise<void> }
const Dots = ({ onClick }: { onClick(): void }) => <button className="icon-btn" aria-haspopup="dialog" aria-label={tr("Boshqa amallar")} onClick={onClick}><EllipsisVertical size={22} aria-hidden /></button>;

/** Grammatika testidan oldin ochiladigan dars va uning videosi */
/** `dirty`: testda saqlanmagan o'zgarish bor, boshqa ekranga o'tilsa yo'qoladi */
function LessonCard({ id, dirty }: { id: string; dirty?: boolean }) {
  const { go, toast } = useShell();
  const { data, reload } = useData<LessonData>("lesson", { id });
  const [url, setUrl] = useState(""), [busy, run] = useRun();
  const put = (input: object, msg: string) => run(async () => { await api("testVideo", { id, ...input }); setUrl(""); await reload(); toast(msg); });
  if (!data) return null;
  const v = data.video, open = (name: string) => (dirty ? toast(tr("Avval testdagi o'zgarishlarni saqlang.")) : go({ name, id }));
  return <section className="card stack"><h2>{tr("Dars va video")}</h2>
    {data.lesson && <button className="btn soft full" onClick={() => open("lesson")}><Eye size={18} aria-hidden />{tr("Darsni ko'rish")}</button>}
    <button className="btn soft full" onClick={() => open("lessonEdit")}>{data.lesson ? <><Pencil size={18} aria-hidden />{tr("Darsni tahrirlash")}</> : <><Plus size={18} aria-hidden />{tr("Dars yozish")}</>}</button>
    <p className={v ? "" : "mute"}>{v ? <><b>{v.title ?? tr("Siz qo'ygan video")}</b>{v.by && <span className="mute">, {v.by}</span>}</> : tr("Video qo'yilmagan.")}</p>
    {v && <div className="row wrap" style={{ gap: "0 20px" }}><button className="link small" onClick={() => openLink(`https://www.youtube.com/watch?v=${v.id}`)}>{tr("Videoni ochish")}</button><button className="link small" style={{ color: "var(--bad)" }} disabled={busy} onClick={() => put({ url: "" }, tr("Video olib tashlandi."))}>{tr("Olib tashlash")}</button></div>}
    {data.changed && <button className="link small" disabled={busy} onClick={() => put({ reset: true }, tr("Tayyor video qaytarildi."))}>{tr("Tayyor videoni qaytarish")}</button>}
    <form className="stack" onSubmit={(e) => { e.preventDefault(); if (url.trim()) void put({ url }, tr("Video saqlandi.")); }}><label className="field">{v ? tr("Boshqa YouTube havolasi") : tr("YouTube havolasi")}<input inputMode="url" autoComplete="off" autoCapitalize="none" placeholder="https://youtu.be/..." value={url} onChange={(e) => setUrl(e.target.value)} /></label>
      {url.trim() && <button className="btn full" disabled={busy}>{tr("Videoni saqlash")}</button>}</form></section>;
}

/** Tayyor testni ko'rish: savollar va to'g'ri javoblar */
function SeedView({ t, forStudent, reload }: EditorProps) {
  const { go, back } = useShell();
  const [assign, setAssign] = useState(false), [menu, setMenu] = useState(false);
  const c = usePrefs().lang === "en" && t.content.passageEn ? { ...t.content, passage: t.content.passageEn } : t.content, exam = !!courseId(t.id)?.exam;
  return (
    <>
      <div className="row between" style={{ alignItems: "flex-start" }}><div className="tight"><h1>{tr(t.title)}</h1><p className="mute">{SKILL[t.skill]}, {t.cefr}, {tr("{n} daqiqa", { n: t.minutes })}{t.archived ? `. ${tr("Arxivda")}` : t.status === "hidden" ? `. ${tr("O'quvchilardan berkitilgan")}` : ""}</p></div><Dots onClick={() => setMenu(true)} /></div>
      <div className="stack">
        {t.status === "published" && !t.archived && <button className="btn full" onClick={() => setAssign(true)}>{tr("Uyga vazifa qilib berish")}</button>}
        {!exam && <button className="btn soft full" onClick={() => go({ name: "editor", id: t.id, edit: true, forStudent })}><Pencil size={18} aria-hidden />{tr("Tahrirlash")}</button>}
      </div>
      {t.skill === "grammar" && !isFinal(t.id) && <LessonCard id={t.id} />}
      {c.audio && <Player url={c.audio === "db" ? `/api/audio?test=${t.id}` : c.audio} label={t.title} />}
      {exam && <p className="note">{tr("Har safar shu savollardan {n} tasi tasodifiy tushadi. O'quvchi kuniga bir marta topshiradi, o'tsa, keyingi darajaga chiqadi.", { n: (c.pick ?? []).reduce((a, b) => a + b, 0) })}</p>}
      {(c.passage || c.prompt || c.cue) && (t.skill === "grammar" ? <details className="card"><summary><b>{tr("Batafsil qoida")}</b></summary><div className="passage" style={{ marginTop: 12 }}>{c.passage}</div></details> : <article className="card passage" lang="en">{c.passage ?? c.prompt ?? c.cue}</article>)}
      {c.model && <details className="card"><summary><b>{tr("Namuna javob")}</b></summary><p className="passage" lang="en" style={{ marginTop: 12 }}>{c.model}</p></details>}
      {!!c.questions?.length && <div className="list">{c.questions.map((q, i) => <div key={i} className="item"><div className="tight"><b lang="en">{i + 1}. {q.prompt}</b>{q.answer && <span className="small mute">{tr("Javob:")}{" "}<span lang="en">{q.answer[0]}</span></span>}</div></div>)}</div>}
      {assign && <AssignSheet testId={t.id} forStudent={forStudent} onClose={() => setAssign(false)} />}
      {menu && <TestMenu t={t} forStudent={forStudent} reload={reload} onGone={back} onClose={() => setMenu(false)} />}
    </>
  );
}

function EditForm({ t, reload, onReset, forStudent }: EditorProps & { onReset(): Promise<void> }) {
  const { tab, toast } = useShell();
  const [title, setTitle] = useState(t.title), [level, setLevel] = useState<Cefr>(t.cefr), [minutes, setMinutes] = useState(String(t.minutes));
  const [c, setC] = useState(t.content);
  const [dirty, setDirty] = useState(false);
  const [assign, setAssign] = useState(false), [menu, setMenu] = useState(false);
  const [audioV, setAudioV] = useState(0);
  const [busy, run] = useRun();
  const edit = (p: Partial<typeof c>) => { setC((o) => ({ ...o, ...p })); setDirty(true); };
  const qs = c.questions ?? [];
  const setQ = (i: number, p: Partial<Question>) => edit({ questions: qs.map((q, k) => (k === i ? { ...q, ...p } : q)) });
  const draft = t.status === "draft";
  const save = (publish: boolean) => run(async () => {
    await api("testSave", { id: t.id, title, skill: t.skill, cefr: level, minutes, content: c, publish });
    setDirty(false); toast(!publish ? tr("Qoralama saqlandi.") : draft ? tr("Test tayyor. Endi uni uyga vazifa qilib bera olasiz.") : tr("O'zgarishlar saqlandi.")); await reload();
  });
  const auto = isAuto(t.skill);
  return (
    <>
      <div className="row between" style={{ alignItems: "flex-start" }}><div className="tight"><h1>{tr(t.title)}</h1><p className="mute">{SKILL[t.skill]}, {t.archived ? tr("arxivda") : draft ? tr("qoralama: o'quvchilar ko'rmaydi") : t.status === "hidden" ? tr("o'quvchilardan berkitilgan") : tr("o'quvchilarga ochiq")}</p></div><Dots onClick={() => setMenu(true)} /></div>
      {t.source === "ai" && draft && <p className="note warn">{tr("Bu testni AI tuzdi. Savol va javoblarni tekshirib chiqing, keyin tasdiqlang.")}</p>}
      {t.source === "seed" && <p className="note">{tr("Bu test ilova bilan kelgan. Saqlasangiz, o'quvchilar yangi holini ko'radi. Asl holiga qaytarish uch nuqta ichida turadi.")}</p>}
      {t.status === "published" && !t.archived && !dirty && <button className="btn full" onClick={() => setAssign(true)}>{tr("Uyga vazifa qilib berish")}</button>}
      <section className="card stack" style={{ gap: 16 }}>
        <label className="field">{tr("Nomi")}<input value={title} maxLength={200} onChange={(e) => { setTitle(e.target.value); setDirty(true); }} /></label>
        <div className="row"><label className="field grow">{tr("Daraja")}<select value={level} onChange={(e) => { setLevel(e.target.value as Cefr); setDirty(true); }}>{LEVELS.map((l) => <option key={l}>{l}</option>)}</select></label><label className="field grow">{tr("Vaqt (daqiqa)")}<input inputMode="numeric" value={minutes} onChange={(e) => { setMinutes(e.target.value); setDirty(true); }} /></label></div>
        {t.skill === "listening" && <div className="field">{tr("Audio (4 MB gacha)")}{c.audio && <Player key={audioV} url={c.audio === "db" ? `/api/audio?test=${t.id}` : c.audio} label={tr("Test audiosi")} />}
          <label className="btn soft file">{c.audio ? tr("Boshqa audio tanlash") : tr("Audio tanlash")}<input type="file" accept="audio/*" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void run(async () => { await upload(`/api/audio?test=${t.id}`, f); setC((o) => ({ ...o, audio: "db" })); setAudioV((v) => v + 1); toast(tr("Audio yuklandi.")); }); }} /></label></div>}
        {t.skill === "listening" && <label className="field">{tr("Audio matni (ixtiyoriy)")}<textarea lang="en" value={c.transcript ?? ""} onChange={(e) => edit({ transcript: e.target.value })} /><small>{tr("O'quvchi uni faqat topshirgandan keyin ko'radi.")}</small></label>}
        {t.skill === "reading" && <label className="field">{tr("Matn")}<textarea rows={12} lang="en" value={c.passage ?? ""} onChange={(e) => edit({ passage: e.target.value })} /></label>}
        {t.skill === "grammar" && <label className="field">{tr("Qoida (ixtiyoriy)")}<textarea rows={10} value={c.passage ?? ""} onChange={(e) => edit({ passage: e.target.value })} /></label>}
        {t.skill === "grammar" && <label className="field">{tr("Qoida inglizchada (ixtiyoriy)")}<textarea rows={6} lang="en" value={c.passageEn ?? ""} onChange={(e) => edit({ passageEn: e.target.value })} /><small>{tr("Ilovani inglizchada ochgan o'quvchiga chiqadi.")}</small></label>}
        {t.skill === "writing" && <><label className="field">{tr("Topshiriq")}<textarea rows={8} lang="en" value={c.prompt ?? ""} onChange={(e) => edit({ prompt: e.target.value })} /></label>
          <label className="field">{tr("Kamida nechta so'z")}<input inputMode="numeric" value={c.minWords ?? ""} onChange={(e) => edit({ minWords: Number(e.target.value.replace(/\D/g, "")) || undefined })} /></label>
          <label className="field">{tr("Namuna javob (ixtiyoriy)")}<textarea rows={6} lang="en" value={c.model ?? ""} onChange={(e) => edit({ model: e.target.value })} /><small>{tr("O'quvchi uni faqat topshirgandan keyin ko'radi.")}</small></label></>}
        {t.skill === "speaking" && <label className="field">{tr("Part 2 kartasi (ixtiyoriy)")}<textarea lang="en" value={c.cue ?? ""} onChange={(e) => edit({ cue: e.target.value })} /></label>}
      </section>
      {t.skill === "grammar" && !isFinal(t.id) && <LessonCard id={t.id} dirty={dirty} />}
      {t.skill !== "writing" && <section className="stack"><h2>{tr("Savollar")}</h2>
        {qs.map((q, i) => <div key={i} className="card stack">
          <div className="row between"><h3>{tr("{n}-savol", { n: i + 1 })}</h3><button className="icon-btn" aria-label={tr("{n}-savolni o'chirish", { n: i + 1 })} onClick={() => edit({ questions: qs.filter((_, k) => k !== i) })}><Trash2 size={18} /></button></div>
          <label className="field">{tr("Savol")}<textarea style={{ minHeight: 72 }} rows={2} lang="en" value={q.prompt} onChange={(e) => setQ(i, { prompt: e.target.value })} /></label>
          {auto && <>
            <label className="field">{tr("Variantlar, har biri yangi qatorda")}<textarea lang="en" rows={4} value={(q.options ?? []).join("\n")} onChange={(e) => setQ(i, { options: e.target.value ? e.target.value.split("\n") : undefined })} /><small>{tr("Bo'sh qoldirsangiz, o'quvchi javobni o'zi yozadi.")}</small></label>
            {q.options?.some((o) => o.trim()) ? <label className="field">{tr("To'g'ri javob")}<select value={q.options.map((o) => o.trim()).includes(q.answer?.[0] ?? "") ? q.answer![0] : ""} onChange={(e) => setQ(i, { answer: [e.target.value] })}><option value="" disabled>{tr("Tanlang")}</option>{[...new Set(q.options.map((o) => o.trim()).filter(Boolean))].map((o) => <option key={o}>{o}</option>)}</select></label>
              : <label className="field">{tr("To'g'ri javob")}<input lang="en" value={(q.answer ?? []).join("/")} onChange={(e) => setQ(i, { answer: e.target.value.split("/") })} /><small>{tr("Bir nechta to'g'ri yozilish bo'lsa, “/” bilan ajrating: 7/seven")}</small></label>}
            <label className="field">{tr("Izoh (ixtiyoriy)")}<input value={q.explain ?? ""} onChange={(e) => setQ(i, { explain: e.target.value })} /></label></>}
          {t.skill === "speaking" && <label className="field">{tr("Javob vaqti (soniya)")}<select value={q.seconds ?? 60} onChange={(e) => setQ(i, { seconds: Number(e.target.value) })}>{[...new Set([30, 40, 60, 90, 120, q.seconds ?? 60])].sort((x, y) => x - y).map((s) => <option key={s}>{s}</option>)}</select></label>}
        </div>)}
        <button className="btn soft full" onClick={() => edit({ questions: [...qs, { prompt: "" }] })}><Plus size={18} aria-hidden />{tr("Savol qo'shish")}</button>
      </section>}
      {(draft || dirty) && <div className="stack">
        <button className="btn full" disabled={busy} onClick={() => save(true)}>{draft ? tr("Tasdiqlash") : tr("O'zgarishlarni saqlash")}</button>
        {draft && <button className="btn plain full" disabled={busy} onClick={() => save(false)}>{tr("Qoralama sifatida saqlash")}</button>}
      </div>}
      {assign && <AssignSheet testId={t.id} forStudent={forStudent} onClose={() => setAssign(false)} />}
      {menu && <TestMenu editing t={t} dirty={dirty} forStudent={forStudent} reload={reload} onReset={onReset} onGone={() => tab("tests")} onClose={() => setMenu(false)} />}
      <Unsaved when={dirty} />
    </>
  );
}

function tomorrow() {
  const d = new Date(); d.setDate(d.getDate() + 1);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T21:00`;
}
function AssignSheet({ testId, forStudent, onClose }: { testId: string; forStudent?: Pupil; onClose(): void }) {
  const { toast, tab } = useShell();
  const { data, fallback } = useData<{ groups: { id: number; name: string; students: number }[] }>("home", {}, true);
  const groups = data?.groups, form = useRef<HTMLFormElement>(null);
  const [group, setGroup] = useState("");
  const [due, setDue] = useState(tomorrow), [note, setNote] = useState<string[]>([]);
  const [busy, run] = useRun(), [ask, setAsk] = useState(false);
  const target = group || String(groups?.[0]?.id ?? ""), typed = note.some((x) => x.trim());
  // Faqat tugma yuboradi: ro'yxat yozayotganda Enter bosilsa, chala vazifa ketib qolmasin
  const send = () => { if (form.current?.reportValidity()) void run(async () => {
    await api("assign", { testId, ...(forStudent ? { userId: forStudent.id } : { groupId: target }), dueAt: new Date(due).toISOString(), note: note.join("\n") });
    toast(tr("Uyga vazifa yuborildi.")); tab("home"); }); };
  return (
    <Sheet title={tr("Uyga vazifa berish")} locked={typed} onClose={() => (typed ? setAsk(true) : onClose())}>
      {!groups ? fallback : !forStudent && !groups.length ? <><p>{tr("Avval guruh oching.")}</p><button className="btn full" onClick={() => tab("groups")}>{tr("Guruh ochish")}</button></> :
        <form ref={form} className="stack" style={{ gap: 16 }} onSubmit={(e) => e.preventDefault()}>
          {forStudent ? <p>{tr("Vazifa faqat bitta o'quvchiga yuboriladi:")}{" "}<b>{forStudent.name}</b>.</p> : <label className="field">{tr("Guruh")}<select value={target} onChange={(e) => setGroup(e.target.value)}>{groups.map((g) => <option key={g.id} value={g.id}>{g.name} ({tr("{n} o'quvchi", { n: g.students })})</option>)}</select></label>}
          <label className="field">{tr("Muddati")}<input type="datetime-local" required value={due} onChange={(e) => setDue(e.target.value)} /></label>
          <StepsInput value={note} onChange={setNote} />
          <button type="button" className="btn full" disabled={busy} onClick={send}>{tr("Yuborish")}</button>
        </form>}
      {ask && <Confirm title={tr("Saqlamasdan chiqasizmi?")} text={tr("Yozganlaringiz yo'qoladi.")} action={tr("Saqlamay chiqish")} onClose={() => setAsk(false)} onYes={async () => onClose()} />}
    </Sheet>
  );
}

const READY = [key("So'z yodlash"), key("Gap tuzish"), key("Qoidani daftarga ko'chirish"), key("Test yechish"), "Listening", "Reading", "Writing", "Speaking"];
/** Vazifada nimalar borligi: tartib bilan, har qatorda bitta ish */
function StepsInput({ value, onChange }: { value: string[]; onChange(v: string[]): void }) {
  // Enter keyingi qatorga o'tkazadi, oxirgisida yangi qator ochadi
  const enter = (e: React.KeyboardEvent<HTMLInputElement>, i: number) => {
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
    e.preventDefault();
    const next = e.currentTarget.closest("fieldset")!.querySelectorAll("input")[i + 1];
    if (next) next.focus(); else if (value[i].trim() && value.length < 10) onChange([...value, ""]);
  };
  return <fieldset className="stack" style={{ border: 0, margin: 0, padding: 0 }}><legend style={{ fontWeight: 600, padding: 0, marginBottom: 4 }}>{tr("Vazifada nimalar bor? (ixtiyoriy)")}</legend>
    <p className="small mute">{tr("Bosib qo'shing, keyin aniqlashtiring. O'quvchi shu tartibda ko'radi.")}</p>
    <div className="chips">{READY.map((r) => <button key={r} type="button" className="chip" disabled={value.length >= 10} onClick={() => onChange([...value.filter((x) => x.trim()), tr(r)])}>{tr(r)}</button>)}</div>
    {value.map((x, i) => <div key={i} className="row"><b className="num">{i + 1}.</b><input aria-label={tr("{n}-ish", { n: i + 1 })} autoFocus={!x} enterKeyHint="next" onKeyDown={(e) => enter(e, i)} maxLength={200} value={x} placeholder={tr("Masalan: 3-unit so'zlarini yodlash")} onChange={(e) => onChange(value.map((y, j) => (j === i ? e.target.value : y)))} />
      <button type="button" className="link" aria-label={tr("{n}-ishni olib tashlash", { n: i + 1 })} onClick={() => onChange(value.filter((_, j) => j !== i))}><Trash2 size={20} aria-hidden /></button></div>)}
    <button type="button" className="btn plain full" disabled={value.length >= 10} onClick={() => onChange([...value, ""])}><Plus size={18} aria-hidden />{tr("O'zim yozaman")}</button></fieldset>;
}

/* ---------- guruhlar ---------- */

export function Groups() {
  const { go } = useShell();
  const { data, fallback } = useData("home", {}, true);
  const [open, setOpen] = useState(false), [name, setName] = useState("");
  const [busy, run] = useRun();
  if (!data) return fallback;
  return (
    <>
      <div className="row between"><h1>{tr("Guruhlar")}</h1><button className="btn sm" onClick={() => setOpen(true)}><Plus size={18} aria-hidden />{tr("Yangi guruh")}</button></div>
      {data.groups.length ? <div className="list">{data.groups.map((g: { id: number; name: string; students: number }) => <Item key={g.id} title={g.name} sub={tr("{n} o'quvchi", { n: g.students })} onClick={() => go({ name: "group", id: g.id })} />)}</div>
        : <p className="card mute">{tr("Hali guruh yo'q. Guruh ochib, taklif havolasini o'quvchilarga yuboring.")}</p>}
      <div className="list"><Item title={tr("Haftalik reyting")} sub={tr("60 soniyalik so'z o'yinida kim oldinda?")} right={<Trophy size={20} color="var(--main)" aria-hidden />} onClick={() => go({ name: "rating" })} /></div>
      {open && <Sheet title={tr("Yangi guruh")} onClose={() => setOpen(false)}><form className="stack" onSubmit={(e) => { e.preventDefault(); void run(async () => { const g = await api("groupCreate", { name }); go({ name: "group", id: g.id }); }); }}>
        <label className="field">{tr("Guruh nomi")}<input autoFocus required maxLength={120} placeholder={tr("Masalan: IELTS kechki guruh")} value={name} onChange={(e) => setName(e.target.value)} /></label><button className="btn full" disabled={busy}>{tr("Ochish")}</button></form></Sheet>}
    </>
  );
}

export function Group({ id }: { id: number }) {
  const { go, back, toast } = useShell();
  const { data, fallback, reload } = useData("group", { id }, true);
  const home = useData("home", {}, true);
  const [del, setDel] = useState(false), [name, setName] = useState<string>();
  const [busy, run] = useRun();
  if (!data) return fallback;
  const bot = home.data?.bot, link = bot ? `https://t.me/${bot}?start=g_${data.code}` : "";
  return (
    <>
      <div className="row between" style={{ alignItems: "flex-start" }}><div className="tight"><h1>{data.name}</h1><p className="mute">{tr("{n} o'quvchi. Guruh kodi:", { n: data.students.length })} <b className="num">{data.code}</b></p></div>
        <button className="icon-btn" aria-label={tr("Guruh nomini o'zgartirish")} onClick={() => setName(data.name)}><Pencil size={20} aria-hidden /></button></div>
      <div className="stack">
        <button className="btn full" disabled={!link} onClick={() => share(link, tr("“{group}” guruhiga qo'shiling", { group: data.name }))}><Share2 size={18} aria-hidden />{tr("O'quvchilarni taklif qilish")}</button>
        <button className="btn plain full" onClick={async () => toast(await copy(link || data.code) ? tr("Nusxalandi.") : tr("Nusxalanmadi."))}>{link ? tr("Havolani nusxalash") : tr("Kodni nusxalash")}</button>
      </div>
      <section className="stack"><h2>{tr("O'quvchilar")}</h2>{data.students.length ? <div className="list">{data.students.map((s: { id: string; name: string; week_seconds: number; done: number; given: number; level: Cefr | null; week: number | null }) =>
        <Item key={s.id} title={s.name} sub={[s.level && s.week && tr(s.week > names.weeks[s.level].length ? "{level}, imtihon vaqti" : "{level}, {n}-hafta", { level: s.level, n: s.week }), tr("Bu hafta: {time}", { time: duration(s.week_seconds) })].filter(Boolean).join(". ")} right={<span className="tag num">{tr("Vazifa {n}/{total}", { n: s.done, total: s.given })}</span>} onClick={() => go({ name: "student", id: s.id, group: { id, name: data.name } })} />)}</div>
        : <p className="card mute">{tr("Hali hech kim qo'shilmagan. Taklif havolasini yuboring.")}</p>}</section>
      <button className="btn danger full" onClick={() => setDel(true)}>{tr("Guruhni o'chirish")}</button>
      {name !== undefined && <Sheet title={tr("Guruh nomi")} onClose={() => setName(undefined)}><form className="stack" onSubmit={(e) => { e.preventDefault(); void run(async () => { await api("groupRename", { id, name }); await reload(); setName(undefined); toast(tr("Guruh nomi o'zgardi.")); }); }}>
        <label className="field">{tr("Yangi nomi")}<input autoFocus required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></label><button className="btn full" disabled={busy}>{tr("Saqlash")}</button></form></Sheet>}
      {del && <Confirm title={tr("Guruhni o'chirasizmi?")} text={tr("Guruh va unga berilgan uyga vazifalar o'chadi. O'quvchilarning natijalari saqlanadi.")} action={tr("O'chirish")} onClose={() => setDel(false)} onYes={async () => { await api("groupDelete", { id }); toast(tr("Guruh o'chirildi.")); back(); }} />}
    </>
  );
}

export function StudentPage({ id, group }: { id: string; group?: { id: number; name: string } }) {
  const { go, back, toast } = useShell();
  const { data, fallback, reload } = useData("student", { id }, true);
  const [out, setOut] = useState(false);
  const [busy, run] = useRun();
  if (!data) return fallback;
  const forStudent: Pupil = { id, name: data.name, level: data.level ?? undefined };
  return (
    <>
      <div className="tight"><h1>{data.name}</h1><p className="mute">{tr("Oxirgi marta {time} kirgan. So'zlar: {seen} ta boshlagan, {learned} ta yodlagan.", { time: when(data.last_seen), seen: data.words.seen, learned: data.words.learned })}</p></div>
      <label className="field">{tr("Daraja")}<select value={data.level ?? ""} disabled={busy} onChange={(e) => run(async () => { await api("studentLevel", { id, level: e.target.value }); await reload(); toast(tr("Daraja saqlandi.")); })}>
        <option value="" disabled>{tr("Tanlanmagan")}</option>{LEVELS.map((l) => <option key={l} value={l}>{l}, {tr(LEVEL_INFO[l].name)}</option>)}</select></label>
      {data.level && <Progress c={data.course} />}
      <Honesty id={id} d={data.independence} ai={data.ai} report={data.ai_report} reload={reload} />
      <Stats s={data.stats} target={data.target_band} onOpen={(a) => go({ name: "attempt", id: a })} />
      <button className="btn full" onClick={() => go({ name: "tests", forStudent })}>{tr("Alohida vazifa berish")}</button>
      {data.ai && <button className="btn soft full" onClick={() => go({ name: "newTest", forStudent })}>{tr("Xatolariga qarab AI test tuzish")}</button>}
      {group && <button className="btn danger full" onClick={() => setOut(true)}>{tr("Guruhdan chiqarish")}</button>}
      {group && out && <Confirm title={tr("Guruhdan chiqarasizmi?")} text={tr("{name} endi “{group}” guruhining vazifalarini olmaydi, boshlab topshirmagan vazifalari o'chadi. Natijalari saqlanadi, havola orqali yana qo'shilishi mumkin.", { name: data.name, group: group.name })} action={tr("Chiqarish")} onClose={() => setOut(false)}
        onYes={async () => { await api("memberRemove", { groupId: group.id, userId: id }); toast(tr("O'quvchi guruhdan chiqarildi.")); back(); }} />}
    </>
  );
}

interface Way { level: Cefr; current: number; done: number; total: number; exam: { best: number | null; passed: boolean } | null; weeks: { n: number; title: string; done: number; total: number }[] }
/** O'quvchi dasturning qayeriga kelgani */
function Progress({ c }: { c: Way }) {
  const now = c.weeks.find((w) => w.n === c.current);
  return <section className="card stack"><div className="tight"><h2>{tr("Dastur")}</h2><p className="small mute">{now ? tr("{level}, {n}-hafta: {title}. Bu haftada {done}/{total} ish bajarilgan.", { level: c.level, n: now.n, title: tr(now.title), done: now.done, total: now.total }) : tr("{level} dasturidagi hamma hafta tugagan.", { level: c.level })}</p></div>
    <Meter value={(c.done / (c.total || 1)) * 100} />
    <div className="weeks" role="img" aria-label={tr("{n}/{total} hafta tugagan", { n: c.weeks.filter((w) => w.done === w.total).length, total: c.weeks.length })}>{c.weeks.map((w) => <span key={w.n} className={`place${w.done === w.total ? " ok" : w.n === c.current ? " now" : ""}`} aria-hidden>{w.done === w.total ? <Check size={16} /> : w.n}</span>)}</div>
    {c.exam?.best != null && <p className="small mute">{tr("Imtihondagi eng yaxshi natijasi: {n}%", { n: c.exam.best })}</p>}</section>;
}

interface Ind { total: number; ok: number; check: number; risk: number; away: number; awaySec: number; pastes: number; activeDays: number; works: ({ id: number; title: string; skill: Skill } & Integrity)[] }
function Honesty({ id, d, ai, report, reload }: { ai: boolean; id: string; d: Ind; report: AiReport | null; reload(): Promise<void> }) {
  const { go } = useShell();
  const [busy, run] = useRun();
  const list = (title: string, items: string[], lang?: string) => items.length > 0 && <div className="tight"><h3>{title}</h3><ul lang={lang} style={{ margin: 0, paddingLeft: 20 }}>{items.map((x) => <li key={x}>{x}</li>)}</ul></div>;
  return <>
    <section className="stack"><div className="tight"><h2>{tr("O'zi ishlayaptimi?")}</h2><p className="small mute">{d.total ? `${tr("Oxirgi {n} ta kuzatilgan ish.", { n: d.total })} ` : ""}{tr("Oxirgi 14 kunning {n} kunida ingliz tiliga vaqt ajratgan.", { n: d.activeDays })}</p></div>
      {!d.total ? <p className="card mute">{tr("Hali kuzatilgan ish yo'q. Birinchi topshirilgan ishdan keyin ko'rinadi.")}</p> : <>
        <div className="figures"><div><b className="num">{d.ok}</b><span>{tr("shubha yo'q")}</span></div><div><b className="num">{d.check}</b><span>{tr("tekshirish kerak")}</span></div><div><b className="num">{d.risk}</b><span>{tr("shubhali")}</span></div></div>
        <div className="figures"><div><b className="num">{d.away}</b><span>{tr("marta chiqqan")}</span></div><div><b className="num">{Math.ceil(d.awaySec / 60)}</b><span>{tr("daqiqa tashqarida")}</span></div><div><b className="num">{d.pastes}</b><span>{tr("matn qo'yishga urinish")}</span></div></div>
        {d.works.length > 0 && <div className="list">{d.works.map((w) => <Item key={w.id} skill={w.skill} title={w.title} sub={<span className="tight" style={{ gap: 6 }}><span>{w.reasons[0]}{w.reasons.length > 1 ? `. ${tr("Yana {n} ta belgi", { n: w.reasons.length - 1 })}` : ""}</span><span><IntegrityTag i={w} /></span></span>} onClick={() => go({ name: "attempt", id: w.id })} />)}</div>}</>}
    </section>
    <section className="card stack" style={{ gap: 16 }}>
      <div className="tight"><h2>{tr("AI xulosasi")}</h2><p className="small mute">{report ? `${tr("{time} yozilgan.", { time: when(report.at) })} ` : ""}{tr("AI ham xato qilishi mumkin, belgilar isbot emas.")}</p></div>
      {report && <><p>{report.summary}</p><div className="note tight"><h3>{tr("Mustaqillik")}</h3><p>{report.independence}</p></div>
        {list(tr("Kuchli tomonlari"), report.strengths)}{list(tr("Qiynalayotgan joylari"), report.weaknesses)}{list(tr("Sizga maslahat"), report.advice)}{list(tr("Og'zaki so'rab ko'ring"), report.questions, "en")}</>}
      {!ai && <p className="small mute">{tr("Yuqoridagi belgilar AI'siz, bepul ishlaydi. AI kaliti ulanmagan bo'lsa ham, xulosani bepul ChatGPT'dan olishingiz mumkin.")}</p>}
      {ai && <button className="btn soft full" disabled={busy} onClick={() => run(async () => { await api("aiStudent", { id }); await reload(); })}>{busy ? tr("AI o'rganmoqda, bir daqiqagacha vaqt oladi…") : report ? tr("Xulosani yangilash") : tr("AI xulosasini olish")}</button>}
      <FreeAi action="studentPrompt" id={id} />
    </section>
  </>;
}

export function TeacherProfile() {
  const { go } = useShell();
  const { data, fallback } = useData("home", {}, true);
  if (!data) return fallback;
  return (
    <>
      <div className="tight"><h1>{data.me.name}</h1><p className="mute">{tr("O'qituvchi, Telegram ID: {id}", { id: data.me.id })}</p></div>
      <Settings />
      <section className="list">
        <Item title="Bot" sub={data.bot ? `@${data.bot}` : tr("Bot tokeni tekshirilmoqda yoki noto'g'ri")} right={<span className={`tag ${data.bot ? "good" : "warn"}`}>{data.bot ? tr("Ulangan") : tr("Ulanmagan")}</span>} />
        <Item title={tr("AI yordamchi")} sub={data.ai.ready ? tr("Bugun {n} ta so'rov ishlatildi, limit {limit} ta", { n: data.ai.used, limit: data.ai.limit }) : tr("Vercel'ga OPENAI_API_KEY kiritilganda ishlaydi")} right={<AiLeft ai={data.ai} />} />
        <Item title={tr("Qo'llanma")} sub={tr("Test va so'z qo'shish, ko'chirganini bilish")} onClick={() => go({ name: "guide" })} />
      </section>
      <p className="small mute">{tr("Tekshirilgan ovozli javoblar 60 kundan, topshirilgan ishlar esa 3 oydan keyin o'zi o'chadi.")}</p>
    </>
  );
}
