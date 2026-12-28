"use client";
import { Archive, ArchiveRestore, Copy, EllipsisVertical, Eye, EyeOff, Pencil, Plus, RotateCcw, Send, Share2, Trash2, Trophy } from "lucide-react";
import { useRef, useState } from "react";
import { SKILL, SKILL_LIST, api, copy, duration, share, upload, when } from "@/lib/client";
import { LEVELS, LEVEL_INFO, type Cefr } from "@/lib/levels";
import type { AiReport, Integrity, Question, Skill, Test } from "@/lib/types";
import { Player } from "./attempt";
import { UnitList, UnitMenu, type UnitRow } from "./units";
import { Confirm, FreeAi, HoldItem, IntegrityTag, Item, LevelChips, Menu, Score, Sheet, Stats, Steps, Unsaved, useData, useKept, useRefresh, useRun, useShell, type Act } from "./ui";

/** Vazifa bitta o'quvchiga berilayotgan bo'lsa, o'sha o'quvchi */
export interface Pupil { id: string; name: string; level?: Cefr }

const AiLeft = ({ ai }: { ai: { ready: boolean; limit: number; used: number } }) => ai.ready
  ? <span className={`tag num${ai.used >= ai.limit ? " bad" : ""}`}>AI: bugun {Math.max(0, ai.limit - ai.used)}/{ai.limit} qoldi</span> : <span className="tag warn">AI ulanmagan</span>;

interface Hw { id: number; title: string; skill: Skill; target: string; total: number; done: number; due_at: string }
export function TeacherHome({ first }: { first?: unknown }) {
  const { go, tab } = useShell();
  const { data, fallback, reload } = useData("home", {}, first);
  useRefresh(reload);
  if (!data) return fallback;
  const live: Hw[] = data.homework.filter((h: Hw) => new Date(h.due_at) > new Date()), past: Hw[] = data.homework.filter((h: Hw) => new Date(h.due_at) <= new Date());
  const rows = (l: Hw[]) => <div className="list">{l.map((h) => <Item key={h.id} skill={h.skill} title={h.title} sub={`${h.target}, ${when(h.due_at)}`} right={<span className={`tag num${h.done >= h.total ? " good" : ""}`}>{h.done}/{h.total}</span>} onClick={() => go({ name: "assignment", id: h.id })} />)}</div>;
  return (
    <>
      <div className="row between wrap"><h1>Salom, {data.me.name.split(" ")[0]}!</h1><AiLeft ai={data.ai} /></div>
      {!data.groups.length ? <section className="hero"><div className="tight"><h2>Birinchi guruhni oching</h2><p className="mute">Keyin taklif havolasini o&apos;quvchilarga yuborasiz.</p></div><button className="btn full" onClick={() => tab("groups")}>Guruh ochish</button></section>
        : <section className="hero"><div className="tight"><h2>{data.queue.length ? `${data.queue.length} ta ish tekshirishni kutmoqda` : "Hamma ishlar tekshirilgan"}</h2><p className="mute">Yangi uyga vazifa berish uchun test tanlang.</p></div><button className="btn full" onClick={() => tab("tests")}>Uyga vazifa berish</button></section>}
      {data.queue.length > 0 && <section className="stack"><h2>Tekshirish kerak</h2><div className="list">{data.queue.map((a: { id: number; skill: Skill; student: string; title: string; integrity: Integrity | null }) =>
        <Item key={a.id} skill={a.skill} title={a.student} sub={a.title} right={<IntegrityTag i={a.integrity} />} onClick={() => go({ name: "attempt", id: a.id })} />)}</div></section>}
      <section className="stack"><h2>Faol uyga vazifalar</h2>{live.length ? rows([...live].reverse()) : <p className="card mute">Hozir faol uyga vazifa yo&apos;q.</p>}</section>
      {past.length > 0 && <section className="stack"><h2>Muddati tugaganlar</h2>{rows(past)}</section>}
    </>
  );
}

export function Assignment({ id }: { id: number }) {
  const { go, back, toast } = useShell();
  const { data, fallback, reload } = useData("assignment", { id });
  useRefresh(reload);
  const [del, setDel] = useState(false);
  if (!data) return fallback;
  return (
    <>
      <div className="tight"><h1>{data.title}</h1><p className="mute">{data.target}. Muddati: {when(data.due_at)}</p></div>
      {data.note && <section className="card"><Steps note={data.note} /></section>}
      <section className="stack"><h2>O&apos;quvchilar</h2>{data.students.length ? <div className="list">{data.students.map((s: { id: string; name: string; attempt_id: number; status: string; seconds: number; late: boolean; band: number; correct: number; total: number; integrity: Integrity | null }) =>
        <Item key={s.id} title={s.name} sub={s.status ? `${duration(s.seconds)} ishlagan${s.late ? ", kechikib topshirgan" : ""}` : "Boshlamagan"}
          right={s.status === "in_progress" ? <span className="tag">Ishlayapti</span> : s.status ? <span className="tags">{s.integrity?.level !== "ok" && <IntegrityTag i={s.integrity} />}<Score a={s} /></span> : <span className="tag bad">Bajarmagan</span>}
          onClick={s.attempt_id ? () => go({ name: "attempt", id: s.attempt_id }) : undefined} />)}</div> : <p className="card mute">Guruhda hali o&apos;quvchi yo&apos;q.</p>}</section>
      <button className="btn danger full" onClick={() => setDel(true)}>Uyga vazifani bekor qilish</button>
      {del && <Confirm title="Vazifani bekor qilasizmi?" text="U o'quvchilar ro'yxatidan yo'qoladi. Topshirilgan ishlarning natijasi saqlanadi, boshlanib topshirilmaganlari o'chadi." action="Bekor qilish" onClose={() => setDel(false)}
        onYes={async () => { await api("assignmentDelete", { id }); toast("Vazifa bekor qilindi."); back(); }} />}
    </>
  );
}

/* ---------- testlar ---------- */

interface Row { id: string; title: string; skill: Skill; cefr: Cefr; level: string; minutes: number; source: string; status: string; archived: boolean; edited: boolean; questions: number }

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
  if (next === "delete") return <Confirm title="Testni o'chirasizmi?" action="O'chirish" onClose={onClose}
    text={`Test ro'yxatlardan yo'qoladi, u bilan berilgan vazifalar bekor bo'ladi. Topshirilgan ishlarning natijasi saqlanadi. ${seed ? "Ilova bilan kelgan testni keyin Arxiv'dan qaytarish mumkin." : "Testning o'zini qaytarib bo'lmaydi."}`}
    onYes={async () => { await api("testDelete", { id: t.id }); await onGone(); toast("Test o'chirildi."); }} />;
  if (next === "reset") return <Confirm title="Asl holiga qaytarasizmi?" text="Siz kiritgan o'zgarishlar o'chadi, test ilova bilan kelgan holiga qaytadi." action="Qaytarish" onClose={onClose}
    onYes={async () => { await api("testReset", { id: t.id }); await onReset(); toast("Test asl holiga qaytdi."); }} />;
  const acts: Act[] = [];
  if (!editing) acts.push({ icon: Pencil, label: "Tahrirlash", sub: "Nomi, savollari va javoblarini o'zgartirish", run: () => go({ name: "editor", id: t.id, edit: true, forStudent }) });
  if (t.status === "published" && !t.archived && !dirty) acts.push({ icon: Send, label: "Uyga vazifa qilib berish", run: ask("assign") });
  if (!dirty) acts.push({ icon: Copy, label: "Nusxa olish", sub: "Shunga o'xshash yangi test tuzish uchun", run: async () => { const r = await api("testCopy", { id: t.id }); go({ name: "editor", id: r.id }); toast("Nusxa ochildi. O'zgartirib, tasdiqlang."); } });
  if (t.status !== "draft" && !t.archived) acts.push({ icon: hidden ? Eye : EyeOff, label: hidden ? "O'quvchilarga ochish" : "O'quvchilardan berkitish", sub: hidden ? "Mashqlar bo'limida yana ko'rinadi" : "Sizda qoladi, o'quvchilar ko'rmaydi",
    run: async () => { await api("testHide", { id: t.id, hide: !hidden }); await reload(); toast(hidden ? "Test o'quvchilarga ochildi." : "Test o'quvchilardan berkitildi."); } });
  acts.push(t.archived ? { icon: ArchiveRestore, label: "Arxivdan chiqarish", run: async () => { await api("testArchive", { id: t.id, on: false }); await reload(); toast("Test ro'yxatga qaytdi."); } }
    : { icon: Archive, label: "Arxivga olish", sub: "Ro'yxatdan olinadi, istalgan payt qaytarasiz", run: async () => { await api("testArchive", { id: t.id, on: true }); await onGone(); toast("Test arxivga olindi."); } });
  if (seed && t.edited) acts.push({ icon: RotateCcw, label: "Asl holiga qaytarish", run: ask("reset") });
  acts.push({ icon: Trash2, label: "O'chirish", danger: true, run: ask("delete") });
  return <Menu title={t.title} acts={acts} onClose={onClose} />;
}
const TestTag = ({ t }: { t: Row }) => t.status === "draft" ? <span className="tag warn">Qoralama</span> : t.status === "hidden" ? <span className="tag">Berkitilgan</span>
  : t.edited ? <span className="tag">O&apos;zgartirilgan</span> : t.source === "seed" ? null : <span className="tag">O&apos;zingizniki</span>;

export function Tests({ forStudent }: { forStudent?: Pupil }) {
  const { go } = useShell();
  const { data, fallback, reload } = useData<Row[]>("tests");
  const [skill, setSkill] = useKept<Skill | "all">("tests-skill", "all"), [what, setWhat] = useKept<"tests" | "words">("tests-what", "tests");
  const [level, setLevel] = useKept<Cefr>(forStudent ? `level-${forStudent.id}` : "tests-level", forStudent?.level ?? "A1");
  const [menu, setMenu] = useState<Row>();
  const list = data?.filter((t) => !t.archived && t.cefr === level && (skill === "all" || t.skill === skill) && (!forStudent || t.status === "published"));
  const words = what === "words" && !forStudent;
  return (
    <>
      <div className="row between"><div className="tight"><h1>{forStudent ? `${forStudent.name} uchun vazifa` : "Testlar"}</h1>{forStudent && <p className="mute">Testni tanlang, keyin muddatini belgilaysiz.</p>}</div>
        {!words && <button className="btn sm" style={{ flex: "none" }} onClick={() => go({ name: "newTest", forStudent })}><Plus size={18} aria-hidden />Yangi test</button>}</div>
      {!forStudent && <div className="seg" role="group" aria-label="Bo'lim">{([["tests", "Testlar"], ["words", "So'zlar"]] as const).map(([k, l]) => <button key={k} aria-pressed={what === k} onClick={() => setWhat(k)}>{l}</button>)}</div>}
      {words ? <UnitList /> : <>
      <LevelChips value={level} onChange={setLevel} />
      <div className="chips">{(["all", ...SKILL_LIST] as const).map((s) => <button key={s} className="chip" aria-pressed={skill === s} onClick={() => setSkill(s)}>{s === "all" ? "Hammasi" : SKILL[s]}</button>)}</div>
      {!list ? fallback : list.length ? <div className="list">{list.map((t) => {
        const p = { skill: t.skill, title: t.title, sub: [t.level, `${t.minutes} daqiqa`].filter(Boolean).join(", "), onClick: () => go({ name: "editor", id: t.id, forStudent }) };
        return forStudent ? <Item key={t.id} {...p} /> : <HoldItem key={t.id} {...p} right={<TestTag t={t} />} onMenu={() => setMenu(t)} />; })}</div> : <p className="card mute">Bu bo&apos;limda test yo&apos;q.</p>}
      {menu && <TestMenu t={menu} reload={reload} onClose={() => setMenu(undefined)} />}</>}
      {!forStudent && <><p className="small mute">Tahrirlash, berkitish, arxiv yoki o&apos;chirish uchun {words ? "unitni" : "testni"} bosib turing yoki yonidagi uch nuqtani bosing.</p>
        <div className="list"><Item title="Arxiv" sub="Arxivga olingan va o'chirilgan mashqlar" onClick={() => go({ name: "archive" })} /><Item title="Qo'llanma" sub="Test va so'z qo'shish, yangilash" onClick={() => go({ name: "guide" })} /></div></>}
    </>
  );
}

/** Arxivga olingan test va unitlar, o'chirilgan tayyor mashqlarni qaytarish */
export function ArchivePage() {
  const { toast } = useShell();
  const { data, fallback, reload } = useData<{ tests: Row[]; units: UnitRow[]; deleted: number }>("archive");
  const [test, setTest] = useState<Row>(), [unit, setUnit] = useState<UnitRow>();
  const [busy, run] = useRun();
  if (!data) return fallback;
  return <>
    <div className="tight"><h1>Arxiv</h1><p className="mute">Bu yerdagi mashqlarni o&apos;quvchilar ko&apos;rmaydi. Avval berilgan vazifalar va natijalar joyida qoladi.</p></div>
    {!data.tests.length && !data.units.length && <p className="card mute">Arxiv bo&apos;sh. Testlar bo&apos;limida mashqni bosib turing va Arxivga olish&apos;ni tanlang.</p>}
    {data.tests.length > 0 && <section className="stack"><h2>Testlar</h2><div className="list">{data.tests.map((t) => <HoldItem key={t.id} skill={t.skill} title={t.title} sub={`${SKILL[t.skill]}, ${t.cefr}`} onClick={() => setTest(t)} onMenu={() => setTest(t)} />)}</div></section>}
    {data.units.length > 0 && <section className="stack"><h2>So&apos;z unitlari</h2><div className="list">{data.units.map((u) => <HoldItem key={u.id} title={u.title} sub={`${u.level}, ${u.count} ta so'z`} onClick={() => setUnit(u)} onMenu={() => setUnit(u)} />)}</div></section>}
    {data.deleted > 0 && <section className="card stack"><div className="tight"><h2>O&apos;chirilgan tayyor mashqlar</h2><p className="small mute">Ilova bilan kelgan {data.deleted} ta mashqni o&apos;chirgansiz. Ularni ro&apos;yxatga qaytarish mumkin.</p></div>
      <button className="btn soft full" disabled={busy} onClick={() => run(async () => { await api("restore"); await reload(); toast("O'chirilgan tayyor mashqlar qaytdi."); })}><RotateCcw size={18} aria-hidden />Hammasini qaytarish</button></section>}
    {test && <TestMenu t={test} reload={reload} onClose={() => setTest(undefined)} />}
    {unit && <UnitMenu u={unit} reload={reload} onClose={() => setUnit(undefined)} />}
  </>;
}

type Mode = "topic" | "import" | "mistakes" | "blank";
export function NewTest({ forStudent }: { forStudent?: Pupil }) {
  const { go, back } = useShell();
  const { data, fallback } = useData("home");
  const [picked, setMode] = useState<Mode>();
  const [skill, setSkill] = useState<Skill>("reading");
  const [text, setText] = useState(""), [title, setTitle] = useState("");
  const [level, setLevel] = useKept<Cefr>(forStudent ? `level-${forStudent.id}` : "tests-level", forStudent?.level ?? "B1");
  const [busy, run] = useRun();
  if (!data) return fallback;
  const ready: boolean = data.ai.ready, mode = picked ?? (ready ? (forStudent ? "mistakes" : "topic") : "blank"), noAi = mode !== "blank" && !ready;
  const modes: [Mode, string][] = [["topic", "Mavzudan AI tuzadi"], ["import", "O'z testim matni"], ["blank", "Qo'lda yozaman"]];
  if (forStudent && ready) modes.unshift(["mistakes", "Xatolaridan AI tuzadi"]);
  const create = () => run(async () => {
    const r = mode === "blank" ? await api("testSave", { title, skill, cefr: level, minutes: skill === "writing" ? 40 : 15, content: skill === "writing" ? { prompt: "" } : { questions: [] } })
      : await api("aiTest", { skill, mode, text, level, studentId: forStudent?.id });
    back(); go({ name: "editor", id: r.id, forStudent });
  });
  return (
    <>
      <div className="row between wrap"><h1>{forStudent ? `${forStudent.name} uchun test` : "Yangi test"}</h1><AiLeft ai={data.ai} /></div>
      <div className="chips">{modes.map(([m, l]) => <button key={m} className="chip" aria-pressed={mode === m} onClick={() => { setMode(m); if (m !== "blank" && skill === "listening") setSkill("reading"); }}>{l}</button>)}</div>
      {mode === "mistakes" && <p className="mute">AI o&apos;quvchining oxirgi xatolarini ko&apos;rib, shularni mashq qildiradigan test tuzadi.</p>}
      <form className="stack" style={{ gap: 18 }} onSubmit={(e) => { e.preventDefault(); void create(); }}>
        <label className="field">Skill<select value={skill} onChange={(e) => setSkill(e.target.value as Skill)}>{SKILL_LIST.filter((s) => mode === "blank" || s !== "listening").map((s) => <option key={s} value={s}>{SKILL[s]}</option>)}</select>
          {mode !== "blank" && <small>Listening uchun audio kerak, uni “Qo&apos;lda yozaman” bo&apos;limida yarating.</small>}</label>
        {mode === "blank" && <label className="field">Test nomi<input required value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} /></label>}
        {(mode === "topic" || mode === "import") && <label className="field">{mode === "topic" ? "Mavzu" : "Test matni"}
          <textarea required rows={mode === "topic" ? 3 : 10} maxLength={15000} value={text} onChange={(e) => setText(e.target.value)} placeholder={mode === "topic" ? "Masalan: climate change, ko'proq True/False/Not Given" : "Matn, savollar va javoblarni shu yerga qo'ying"} />
          {mode === "import" && <small>Faqat o&apos;zingiz yaratgan yoki foydalanishga ruxsatingiz bor testlarni qo&apos;ying.</small>}</label>}
        <label className="field">Daraja<select value={level} onChange={(e) => setLevel(e.target.value as Cefr)}>{LEVELS.map((l) => <option key={l} value={l}>{l}, {LEVEL_INFO[l].name}</option>)}</select></label>
        {noAi && <p className="note warn">AI hali ulanmagan. Hozircha “Qo&apos;lda yozaman” bo&apos;limidan foydalaning.</p>}
        <button className="btn full" disabled={busy || noAi}>{busy && mode !== "blank" ? "AI tuzmoqda, bir daqiqagacha vaqt oladi…" : mode === "blank" ? "Davom etish" : "Test tuzish"}</button>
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
  return data.source === "seed" && !edit ? <SeedView {...p} /> : <EditForm key={version} {...p} onReset={async () => { await reload(); setVersion((v) => v + 1); }} />;
}
interface EditorProps { t: Test; forStudent?: Pupil; reload(): Promise<void> }
const Dots = ({ onClick }: { onClick(): void }) => <button className="icon-btn" aria-haspopup="dialog" aria-label="Boshqa amallar" onClick={onClick}><EllipsisVertical size={22} aria-hidden /></button>;

/** Tayyor testni ko'rish: savollar va to'g'ri javoblar */
function SeedView({ t, forStudent, reload }: EditorProps) {
  const { go, back } = useShell();
  const [assign, setAssign] = useState(false), [menu, setMenu] = useState(false);
  const c = t.content;
  return (
    <>
      <div className="row between" style={{ alignItems: "flex-start" }}><div className="tight"><h1>{t.title}</h1><p className="mute">{SKILL[t.skill]}, {t.cefr}, {t.minutes} daqiqa{t.archived ? ". Arxivda" : t.status === "hidden" ? ". O'quvchilardan berkitilgan" : ""}</p></div><Dots onClick={() => setMenu(true)} /></div>
      <div className="stack">
        {t.status === "published" && !t.archived && <button className="btn full" onClick={() => setAssign(true)}>Uyga vazifa qilib berish</button>}
        <button className="btn soft full" onClick={() => go({ name: "editor", id: t.id, edit: true, forStudent })}><Pencil size={18} aria-hidden />Tahrirlash</button>
      </div>
      {c.audio && <Player url={c.audio === "db" ? `/api/audio?test=${t.id}` : c.audio} label={t.title} />}
      {(c.passage || c.prompt || c.cue) && <article className="card passage" lang="en">{c.passage ?? c.prompt ?? c.cue}</article>}
      {!!c.questions?.length && <div className="list">{c.questions.map((q, i) => <div key={i} className="item"><div className="tight"><b lang="en">{i + 1}. {q.prompt}</b>{q.answer && <span className="small mute">Javob: <span lang="en">{q.answer[0]}</span></span>}</div></div>)}</div>}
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
    setDirty(false); toast(!publish ? "Qoralama saqlandi." : draft ? "Test tayyor. Endi uni uyga vazifa qilib bera olasiz." : "O'zgarishlar saqlandi."); await reload();
  });
  const auto = t.skill === "reading" || t.skill === "listening";
  return (
    <>
      <div className="row between" style={{ alignItems: "flex-start" }}><div className="tight"><h1>{t.title}</h1><p className="mute">{SKILL[t.skill]}, {t.archived ? "arxivda" : draft ? "qoralama: o'quvchilar ko'rmaydi" : t.status === "hidden" ? "o'quvchilardan berkitilgan" : "o'quvchilarga ochiq"}</p></div><Dots onClick={() => setMenu(true)} /></div>
      {t.source === "ai" && draft && <p className="note warn">Bu testni AI tuzdi. Savol va javoblarni tekshirib chiqing, keyin tasdiqlang.</p>}
      {t.source === "seed" && <p className="note">Bu test ilova bilan kelgan. Saqlasangiz, o&apos;quvchilar yangi holini ko&apos;radi. Asl holiga qaytarish uch nuqta ichida turadi.</p>}
      {t.status === "published" && !t.archived && !dirty && <button className="btn full" onClick={() => setAssign(true)}>Uyga vazifa qilib berish</button>}
      <section className="card stack" style={{ gap: 16 }}>
        <label className="field">Nomi<input value={title} maxLength={200} onChange={(e) => { setTitle(e.target.value); setDirty(true); }} /></label>
        <div className="row"><label className="field grow">Daraja<select value={level} onChange={(e) => { setLevel(e.target.value as Cefr); setDirty(true); }}>{LEVELS.map((l) => <option key={l}>{l}</option>)}</select></label><label className="field grow">Vaqt (daqiqa)<input inputMode="numeric" value={minutes} onChange={(e) => { setMinutes(e.target.value); setDirty(true); }} /></label></div>
        {t.skill === "listening" && <div className="field">Audio (4 MB gacha){c.audio && <Player key={audioV} url={c.audio === "db" ? `/api/audio?test=${t.id}` : c.audio} label="Test audiosi" />}
          <label className="btn soft file">{c.audio ? "Boshqa audio tanlash" : "Audio tanlash"}<input type="file" accept="audio/*" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void run(async () => { await upload(`/api/audio?test=${t.id}`, f); setC((o) => ({ ...o, audio: "db" })); setAudioV((v) => v + 1); toast("Audio yuklandi."); }); }} /></label></div>}
        {t.skill === "listening" && <label className="field">Audio matni (ixtiyoriy)<textarea lang="en" value={c.transcript ?? ""} onChange={(e) => edit({ transcript: e.target.value })} /><small>O&apos;quvchi uni faqat topshirgandan keyin ko&apos;radi.</small></label>}
        {t.skill === "reading" && <label className="field">Matn<textarea rows={12} lang="en" value={c.passage ?? ""} onChange={(e) => edit({ passage: e.target.value })} /></label>}
        {t.skill === "writing" && <><label className="field">Topshiriq<textarea rows={8} lang="en" value={c.prompt ?? ""} onChange={(e) => edit({ prompt: e.target.value })} /></label>
          <label className="field">Kamida nechta so&apos;z<input inputMode="numeric" value={c.minWords ?? ""} onChange={(e) => edit({ minWords: Number(e.target.value.replace(/\D/g, "")) || undefined })} /></label></>}
        {t.skill === "speaking" && <label className="field">Part 2 kartasi (ixtiyoriy)<textarea lang="en" value={c.cue ?? ""} onChange={(e) => edit({ cue: e.target.value })} /></label>}
      </section>
      {t.skill !== "writing" && <section className="stack"><h2>Savollar</h2>
        {qs.map((q, i) => <div key={i} className="card stack">
          <div className="row between"><h3>{i + 1}-savol</h3><button className="icon-btn" aria-label={`${i + 1}-savolni o'chirish`} onClick={() => edit({ questions: qs.filter((_, k) => k !== i) })}><Trash2 size={18} /></button></div>
          <label className="field">Savol<textarea style={{ minHeight: 72 }} rows={2} lang="en" value={q.prompt} onChange={(e) => setQ(i, { prompt: e.target.value })} /></label>
          {auto && <>
            <label className="field">Variantlar, har biri yangi qatorda<textarea lang="en" rows={4} value={(q.options ?? []).join("\n")} onChange={(e) => setQ(i, { options: e.target.value ? e.target.value.split("\n") : undefined })} /><small>Bo&apos;sh qoldirsangiz, o&apos;quvchi javobni o&apos;zi yozadi.</small></label>
            {q.options?.some((o) => o.trim()) ? <label className="field">To&apos;g&apos;ri javob<select value={q.options.map((o) => o.trim()).includes(q.answer?.[0] ?? "") ? q.answer![0] : ""} onChange={(e) => setQ(i, { answer: [e.target.value] })}><option value="" disabled>Tanlang</option>{[...new Set(q.options.map((o) => o.trim()).filter(Boolean))].map((o) => <option key={o}>{o}</option>)}</select></label>
              : <label className="field">To&apos;g&apos;ri javob<input lang="en" value={(q.answer ?? []).join("/")} onChange={(e) => setQ(i, { answer: e.target.value.split("/") })} /><small>Bir nechta to&apos;g&apos;ri yozilish bo&apos;lsa, “/” bilan ajrating: 7/seven</small></label>}
            <label className="field">Izoh (ixtiyoriy)<input value={q.explain ?? ""} onChange={(e) => setQ(i, { explain: e.target.value })} /></label></>}
          {t.skill === "speaking" && <label className="field">Javob vaqti (soniya)<select value={q.seconds ?? 60} onChange={(e) => setQ(i, { seconds: Number(e.target.value) })}>{[...new Set([30, 40, 60, 90, 120, q.seconds ?? 60])].sort((x, y) => x - y).map((s) => <option key={s}>{s}</option>)}</select></label>}
        </div>)}
        <button className="btn soft full" onClick={() => edit({ questions: [...qs, { prompt: "" }] })}><Plus size={18} aria-hidden />Savol qo&apos;shish</button>
      </section>}
      {(draft || dirty) && <div className="stack">
        <button className="btn full" disabled={busy} onClick={() => save(true)}>{draft ? "Tasdiqlash" : "O'zgarishlarni saqlash"}</button>
        {draft && <button className="btn plain full" disabled={busy} onClick={() => save(false)}>Qoralama sifatida saqlash</button>}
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
  const { data, fallback } = useData<{ groups: { id: number; name: string; students: number }[] }>("home");
  const groups = data?.groups, form = useRef<HTMLFormElement>(null);
  const [group, setGroup] = useState("");
  const [due, setDue] = useState(tomorrow), [note, setNote] = useState<string[]>([]);
  const [busy, run] = useRun();
  const target = group || String(groups?.[0]?.id ?? "");
  // Faqat tugma yuboradi: ro'yxat yozayotganda Enter bosilsa, chala vazifa ketib qolmasin
  const send = () => { if (form.current?.reportValidity()) void run(async () => {
    await api("assign", { testId, ...(forStudent ? { userId: forStudent.id } : { groupId: target }), dueAt: new Date(due).toISOString(), note: note.join("\n") });
    toast("Uyga vazifa yuborildi."); tab("home"); }); };
  return (
    <Sheet title="Uyga vazifa berish" locked={note.some((x) => x.trim())} onClose={onClose}>
      {!groups ? fallback : !forStudent && !groups.length ? <><p>Avval guruh oching.</p><button className="btn full" onClick={() => tab("groups")}>Guruh ochish</button></> :
        <form ref={form} className="stack" style={{ gap: 16 }} onSubmit={(e) => e.preventDefault()}>
          {forStudent ? <p>Vazifa faqat bitta o&apos;quvchiga yuboriladi: <b>{forStudent.name}</b>.</p> : <label className="field">Guruh<select value={target} onChange={(e) => setGroup(e.target.value)}>{groups.map((g) => <option key={g.id} value={g.id}>{g.name} ({g.students} o&apos;quvchi)</option>)}</select></label>}
          <label className="field">Muddati<input type="datetime-local" required value={due} onChange={(e) => setDue(e.target.value)} /></label>
          <StepsInput value={note} onChange={setNote} />
          <button type="button" className="btn full" disabled={busy} onClick={send}>Yuborish</button>
        </form>}
    </Sheet>
  );
}

const READY = ["So'z yodlash", "Gap tuzish", "Qoidani daftarga ko'chirish", "Test yechish", "Listening", "Reading", "Writing", "Speaking"];
/** Vazifada nimalar borligi: tartib bilan, har qatorda bitta ish */
function StepsInput({ value, onChange }: { value: string[]; onChange(v: string[]): void }) {
  // Enter keyingi qatorga o'tkazadi, oxirgisida yangi qator ochadi
  const enter = (e: React.KeyboardEvent<HTMLInputElement>, i: number) => {
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
    e.preventDefault();
    const next = e.currentTarget.closest("fieldset")!.querySelectorAll("input")[i + 1];
    if (next) next.focus(); else if (value[i].trim() && value.length < 10) onChange([...value, ""]);
  };
  return <fieldset className="stack" style={{ border: 0, margin: 0, padding: 0 }}><legend style={{ fontWeight: 600, padding: 0, marginBottom: 4 }}>Vazifada nimalar bor? (ixtiyoriy)</legend>
    <p className="small mute">Bosib qo&apos;shing, keyin aniqlashtiring. O&apos;quvchi shu tartibda ko&apos;radi.</p>
    <div className="chips">{READY.map((r) => <button key={r} type="button" className="chip" disabled={value.length >= 10} onClick={() => onChange([...value.filter((x) => x.trim()), r])}>{r}</button>)}</div>
    {value.map((x, i) => <div key={i} className="row"><b className="num">{i + 1}.</b><input aria-label={`${i + 1}-ish`} autoFocus={!x} enterKeyHint="next" onKeyDown={(e) => enter(e, i)} maxLength={200} value={x} placeholder="Masalan: 3-unit so'zlarini yodlash" onChange={(e) => onChange(value.map((y, j) => (j === i ? e.target.value : y)))} />
      <button type="button" className="link" aria-label={`${i + 1}-ishni olib tashlash`} onClick={() => onChange(value.filter((_, j) => j !== i))}><Trash2 size={20} aria-hidden /></button></div>)}
    <button type="button" className="btn plain full" disabled={value.length >= 10} onClick={() => onChange([...value, ""])}><Plus size={18} aria-hidden />O&apos;zim yozaman</button></fieldset>;
}

/* ---------- guruhlar ---------- */

export function Groups() {
  const { go } = useShell();
  const { data, fallback } = useData("home");
  const [open, setOpen] = useState(false), [name, setName] = useState("");
  const [busy, run] = useRun();
  if (!data) return fallback;
  return (
    <>
      <div className="row between"><h1>Guruhlar</h1><button className="btn sm" onClick={() => setOpen(true)}><Plus size={18} aria-hidden />Yangi guruh</button></div>
      {data.groups.length ? <div className="list">{data.groups.map((g: { id: number; name: string; students: number }) => <Item key={g.id} title={g.name} sub={`${g.students} o'quvchi`} onClick={() => go({ name: "group", id: g.id })} />)}</div>
        : <p className="card mute">Hali guruh yo&apos;q. Guruh ochib, taklif havolasini o&apos;quvchilarga yuboring.</p>}
      <div className="list"><Item title="Haftalik reyting" sub="60 soniyalik so'z o'yinida kim oldinda?" right={<Trophy size={20} color="var(--main)" aria-hidden />} onClick={() => go({ name: "rating" })} /></div>
      {open && <Sheet title="Yangi guruh" onClose={() => setOpen(false)}><form className="stack" onSubmit={(e) => { e.preventDefault(); void run(async () => { const g = await api("groupCreate", { name }); go({ name: "group", id: g.id }); }); }}>
        <label className="field">Guruh nomi<input autoFocus required maxLength={120} placeholder="Masalan: IELTS kechki guruh" value={name} onChange={(e) => setName(e.target.value)} /></label><button className="btn full" disabled={busy}>Ochish</button></form></Sheet>}
    </>
  );
}

export function Group({ id }: { id: number }) {
  const { go, back, toast } = useShell();
  const { data, fallback, reload } = useData("group", { id });
  const home = useData("home");
  const [del, setDel] = useState(false), [name, setName] = useState<string>();
  const [busy, run] = useRun();
  if (!data) return fallback;
  const bot = home.data?.bot, link = bot ? `https://t.me/${bot}?start=g_${data.code}` : "";
  return (
    <>
      <div className="row between" style={{ alignItems: "flex-start" }}><div className="tight"><h1>{data.name}</h1><p className="mute">{data.students.length} o&apos;quvchi. Guruh kodi: <b className="num">{data.code}</b></p></div>
        <button className="icon-btn" aria-label="Guruh nomini o'zgartirish" onClick={() => setName(data.name)}><Pencil size={20} aria-hidden /></button></div>
      <div className="stack">
        <button className="btn full" disabled={!link} onClick={() => share(link, `"${data.name}" guruhiga qo'shiling`)}><Share2 size={18} aria-hidden />O&apos;quvchilarni taklif qilish</button>
        <button className="btn plain full" onClick={async () => toast(await copy(link || data.code) ? "Nusxalandi." : "Nusxalanmadi.")}>{link ? "Havolani nusxalash" : "Kodni nusxalash"}</button>
      </div>
      <section className="stack"><h2>O&apos;quvchilar</h2>{data.students.length ? <div className="list">{data.students.map((s: { id: string; name: string; week_seconds: number; done: number; given: number }) =>
        <Item key={s.id} title={s.name} sub={`Bu hafta: ${duration(s.week_seconds)}`} right={<span className="tag num">Vazifa {s.done}/{s.given}</span>} onClick={() => go({ name: "student", id: s.id, group: { id, name: data.name } })} />)}</div>
        : <p className="card mute">Hali hech kim qo&apos;shilmagan. Taklif havolasini yuboring.</p>}</section>
      <button className="btn danger full" onClick={() => setDel(true)}>Guruhni o&apos;chirish</button>
      {name !== undefined && <Sheet title="Guruh nomi" onClose={() => setName(undefined)}><form className="stack" onSubmit={(e) => { e.preventDefault(); void run(async () => { await api("groupRename", { id, name }); await reload(); setName(undefined); toast("Guruh nomi o'zgardi."); }); }}>
        <label className="field">Yangi nomi<input autoFocus required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></label><button className="btn full" disabled={busy}>Saqlash</button></form></Sheet>}
      {del && <Confirm title="Guruhni o'chirasizmi?" text="Guruh va unga berilgan uyga vazifalar o'chadi. O'quvchilarning natijalari saqlanadi." action="O'chirish" onClose={() => setDel(false)} onYes={async () => { await api("groupDelete", { id }); toast("Guruh o'chirildi."); back(); }} />}
    </>
  );
}

export function StudentPage({ id, group }: { id: string; group?: { id: number; name: string } }) {
  const { go, back, toast } = useShell();
  const { data, fallback, reload } = useData("student", { id });
  const [out, setOut] = useState(false);
  const [busy, run] = useRun();
  if (!data) return fallback;
  const forStudent: Pupil = { id, name: data.name, level: data.level ?? undefined };
  return (
    <>
      <div className="tight"><h1>{data.name}</h1><p className="mute">Oxirgi marta {when(data.last_seen)} kirgan. So&apos;zlar: {data.words.seen} ta boshlagan, {data.words.learned} ta yodlagan.</p></div>
      <label className="field">Daraja<select value={data.level ?? ""} disabled={busy} onChange={(e) => run(async () => { await api("studentLevel", { id, level: e.target.value }); await reload(); toast("Daraja saqlandi."); })}>
        <option value="" disabled>Tanlanmagan</option>{LEVELS.map((l) => <option key={l} value={l}>{l}, {LEVEL_INFO[l].name}</option>)}</select></label>
      <Honesty id={id} d={data.independence} ai={data.ai} report={data.ai_report} reload={reload} />
      <Stats s={data.stats} target={data.target_band} onOpen={(a) => go({ name: "attempt", id: a })} />
      <button className="btn full" onClick={() => go({ name: "tests", forStudent })}>Alohida vazifa berish</button>
      {data.ai && <button className="btn soft full" onClick={() => go({ name: "newTest", forStudent })}>Xatolariga qarab AI test tuzish</button>}
      {group && <button className="btn danger full" onClick={() => setOut(true)}>Guruhdan chiqarish</button>}
      {group && out && <Confirm title="Guruhdan chiqarasizmi?" text={`${data.name} endi "${group.name}" guruhining vazifalarini olmaydi, boshlab topshirmagan vazifalari o'chadi. Natijalari saqlanadi, havola orqali yana qo'shilishi mumkin.`} action="Chiqarish" onClose={() => setOut(false)}
        onYes={async () => { await api("memberRemove", { groupId: group.id, userId: id }); toast("O'quvchi guruhdan chiqarildi."); back(); }} />}
    </>
  );
}

interface Ind { total: number; ok: number; check: number; risk: number; away: number; awaySec: number; pastes: number; activeDays: number; works: ({ id: number; title: string; skill: Skill } & Integrity)[] }
function Honesty({ id, d, ai, report, reload }: { ai: boolean; id: string; d: Ind; report: AiReport | null; reload(): Promise<void> }) {
  const { go } = useShell();
  const [busy, run] = useRun();
  const list = (title: string, items: string[], lang?: string) => items.length > 0 && <div className="tight"><h3>{title}</h3><ul lang={lang} style={{ margin: 0, paddingLeft: 20 }}>{items.map((x) => <li key={x}>{x}</li>)}</ul></div>;
  return <>
    <section className="stack"><div className="tight"><h2>O&apos;zi ishlayaptimi?</h2><p className="small mute">{d.total ? `Oxirgi ${d.total} ta kuzatilgan ish. ` : ""}Oxirgi 14 kunning {d.activeDays} kunida ingliz tiliga vaqt ajratgan.</p></div>
      {!d.total ? <p className="card mute">Hali kuzatilgan ish yo&apos;q. Birinchi topshirilgan ishdan keyin ko&apos;rinadi.</p> : <>
        <div className="figures"><div><b className="num">{d.ok}</b><span>shubha yo&apos;q</span></div><div><b className="num">{d.check}</b><span>tekshirish kerak</span></div><div><b className="num">{d.risk}</b><span>shubhali</span></div></div>
        <div className="figures"><div><b className="num">{d.away}</b><span>marta chiqqan</span></div><div><b className="num">{duration(d.awaySec)}</b><span>tashqarida</span></div><div><b className="num">{d.pastes}</b><span>matn qo&apos;yishga urinish</span></div></div>
        {d.works.length > 0 && <div className="list">{d.works.map((w) => <Item key={w.id} skill={w.skill} title={w.title} sub={`${w.reasons[0]}${w.reasons.length > 1 ? `. Yana ${w.reasons.length - 1} ta belgi` : ""}`} right={<IntegrityTag i={w} />} onClick={() => go({ name: "attempt", id: w.id })} />)}</div>}</>}
    </section>
    <section className="card stack" style={{ gap: 16 }}>
      <div className="tight"><h2>AI xulosasi</h2><p className="small mute">{report ? `${when(report.at)} yozilgan. ` : ""}AI ham xato qilishi mumkin, belgilar isbot emas.</p></div>
      {report && <><p>{report.summary}</p><div className="note tight"><h3>Mustaqillik</h3><p>{report.independence}</p></div>
        {list("Kuchli tomonlari", report.strengths)}{list("Qiynalayotgan joylari", report.weaknesses)}{list("Sizga maslahat", report.advice)}{list("Og'zaki so'rab ko'ring", report.questions, "en")}</>}
      {!ai && <p className="small mute">Yuqoridagi belgilar AI&apos;siz, bepul ishlaydi. AI kaliti ulanmagan bo&apos;lsa ham, xulosani bepul ChatGPT&apos;dan olishingiz mumkin.</p>}
      {ai && <button className="btn soft full" disabled={busy} onClick={() => run(async () => { await api("aiStudent", { id }); await reload(); })}>{busy ? "AI o'rganmoqda, bir daqiqagacha vaqt oladi…" : report ? "Xulosani yangilash" : "AI xulosasini olish"}</button>}
      <FreeAi action="studentPrompt" id={id} />
    </section>
  </>;
}

export function TeacherProfile() {
  const { go } = useShell();
  const { data, fallback } = useData("home");
  if (!data) return fallback;
  return (
    <>
      <div className="tight"><h1>{data.me.name}</h1><p className="mute">O&apos;qituvchi, Telegram ID: {data.me.id}</p></div>
      <section className="list">
        <Item title="Bot" sub={data.bot ? `@${data.bot}` : "Bot tokeni tekshirilmoqda yoki noto'g'ri"} right={<span className={`tag ${data.bot ? "good" : "warn"}`}>{data.bot ? "Ishlayapti" : "Ulanmagan"}</span>} />
        <Item title="AI yordamchi" sub={data.ai.ready ? `Bugun ${data.ai.used} ta so'rov ishlatildi, limit ${data.ai.limit} ta` : "Vercel'ga OPENAI_API_KEY kiritilganda ishlaydi"} right={<AiLeft ai={data.ai} />} />
        <Item title="Qo'llanma" sub="Test va so'z qo'shish, ko'chirganini bilish" onClick={() => go({ name: "guide" })} />
      </section>
      <p className="small mute">Tekshirilgan ovozli javoblar 60 kundan, topshirilgan ishlar esa 3 oydan keyin o&apos;zi o&apos;chadi.</p>
    </>
  );
}
