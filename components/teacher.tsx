"use client";
import { Plus, Share2, Trash2 } from "lucide-react";
import { useState } from "react";
import { SKILL, SKILL_LIST, api, copy, duration, share, upload, when } from "@/lib/client";
import { LEVELS, LEVEL_INFO, type Cefr } from "@/lib/levels";
import type { AiReport, Integrity, Question, Skill, Test } from "@/lib/types";
import { Player } from "./attempt";
import { UnitList } from "./units";
import { Confirm, FreeAi, IntegrityTag, Item, LevelChips, Score, Sheet, Stats, Steps, useData, useRun, useShell } from "./ui";

const AiLeft = ({ ai }: { ai: { ready: boolean; limit: number; used: number } }) => ai.ready
  ? <span className={`tag num${ai.used >= ai.limit ? " bad" : ""}`}>AI: bugun {Math.max(0, ai.limit - ai.used)}/{ai.limit} qoldi</span> : <span className="tag warn">AI ulanmagan</span>;

interface Hw { id: number; title: string; skill: Skill; target: string; total: number; done: number; due_at: string }
export function TeacherHome() {
  const { go, tab } = useShell();
  const { data, fallback } = useData("home");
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
  const [del, setDel] = useState(false);
  const [busy, run] = useRun();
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

interface Row { id: string; title: string; skill: Skill; cefr: Cefr; level: string; minutes: number; source: string; status: string; questions: number }
export function Tests() {
  const { go } = useShell();
  const { data, fallback } = useData<Row[]>("tests");
  const [skill, setSkill] = useState<Skill | "all">("all");
  const [what, setWhat] = useState<"tests" | "words">("tests"), [level, setLevel] = useState<Cefr>("A1");
  const list = data?.filter((t) => t.cefr === level && (skill === "all" || t.skill === skill));
  return (
    <>
      <div className="row between"><h1>Testlar</h1><button className="btn sm" onClick={() => go({ name: "newTest" })}><Plus size={18} aria-hidden />Yangi test</button></div>
      <div className="seg" role="group" aria-label="Bo'lim">{([["tests", "Testlar"], ["words", "So'zlar"]] as const).map(([k, l]) => <button key={k} aria-pressed={what === k} onClick={() => setWhat(k)}>{l}</button>)}</div>
      {what === "words" ? <UnitList /> : <>
      <LevelChips value={level} onChange={setLevel} />
      <div className="chips">{(["all", ...SKILL_LIST] as const).map((s) => <button key={s} className="chip" aria-pressed={skill === s} onClick={() => setSkill(s)}>{s === "all" ? "Hammasi" : SKILL[s]}</button>)}</div>
      {!list ? fallback : list.length ? <div className="list">{list.map((t) => <Item key={t.id} skill={t.skill} title={t.title} sub={[t.level, `${t.minutes} daqiqa`].filter(Boolean).join(", ")}
        right={t.status === "draft" ? <span className="tag warn">Qoralama</span> : t.status === "hidden" ? <span className="tag">Yashirilgan</span> : t.source === "seed" ? null : <span className="tag">O&apos;zingizniki</span>} onClick={() => go({ name: "editor", id: t.id })} />)}</div> : <p className="card mute">Bu bo&apos;limda test yo&apos;q.</p>}</>}
      <button className="link" onClick={() => go({ name: "guide" })}>Qanday qo&apos;shish va yangilash kerak?</button>
    </>
  );
}

export function NewTest({ studentId, studentName }: { studentId?: string; studentName?: string }) {
  const { go, back } = useShell();
  const { data } = useData("home");
  const [mode, setMode] = useState<"topic" | "import" | "mistakes" | "blank">(studentId ? "mistakes" : "topic");
  const [skill, setSkill] = useState<Skill>("reading");
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const [level, setLevel] = useState<Cefr>("B1");
  const [busy, run] = useRun();
  const noAi = mode !== "blank" && (data ? !data.ai.ready : false);
  const create = () => run(async () => {
    const r = mode === "blank" ? await api("testSave", { title, skill, cefr: level, minutes: skill === "writing" ? 40 : 15, content: skill === "writing" ? { prompt: "" } : { questions: [] } })
      : await api("aiTest", { skill, mode, text, level, studentId });
    back(); go({ name: "editor", id: r.id, forStudent: studentId });
  });
  return (
    <>
      <div className="row between wrap"><h1>{studentId ? `${studentName} uchun test` : "Yangi test"}</h1>{data && <AiLeft ai={data.ai} />}</div>
      {studentId ? <p className="mute">AI o&apos;quvchining oxirgi xatolarini ko&apos;rib, shularni mashq qildiradigan test tuzadi.</p>
        : <div className="chips">{([["topic", "Mavzudan AI tuzadi"], ["import", "O'z testim matni"], ["blank", "Qo'lda yozaman"]] as const).map(([m, l]) => <button key={m} className="chip" aria-pressed={mode === m} onClick={() => setMode(m)}>{l}</button>)}</div>}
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
    </>
  );
}

export function Editor({ id, forStudent }: { id: string; forStudent?: string }) {
  const { data, fallback, reload } = useData<Test>("test", { id });
  if (!data) return fallback;
  return data.source !== "seed" ? <EditForm key={data.status} t={data} reload={reload} forStudent={forStudent} /> : <SeedView t={data} reload={reload} />;
}

function SeedView({ t, reload }: { t: Test; reload(): Promise<void> }) {
  const { go, back, toast } = useShell();
  const [busy, run] = useRun();
  const hidden = t.status === "hidden";
  const [assign, setAssign] = useState(false);
  const c = t.content;
  return (
    <>
      <div className="tight"><h1>{t.title}</h1><p className="mute">{SKILL[t.skill]}, {t.cefr}, {t.minutes} daqiqa{hidden ? ". O'quvchilardan yashirilgan" : ""}</p></div>
      {!hidden && <button className="btn full" onClick={() => setAssign(true)}>Uyga vazifa qilib berish</button>}
      {c.audio && <Player url={c.audio} label={t.title} />}
      {(c.passage || c.prompt || c.cue) && <article className="card passage" lang="en">{c.passage ?? c.prompt ?? c.cue}</article>}
      {!!c.questions?.length && <div className="list">{c.questions.map((q, i) => <div key={i} className="item"><div className="tight"><b lang="en">{i + 1}. {q.prompt}</b>{q.answer && <span className="small mute">Javob: <span lang="en">{q.answer[0]}</span></span>}</div></div>)}</div>}
      <div className="stack">
        <button className="btn soft full" disabled={busy} onClick={() => run(async () => { const r = await api("testCopy", { id: t.id }); back(); go({ name: "editor", id: r.id }); toast("Nusxa ochildi. O'zgartirib, tasdiqlang."); })}>Nusxa olib o&apos;zgartirish</button>
        <button className="btn plain full" disabled={busy} onClick={() => run(async () => { await api("testHide", { id: t.id, hide: !hidden }); await reload(); })}>{hidden ? "O'quvchilarga ochish" : "O'quvchilardan yashirish"}</button>
      </div>
      {assign && <AssignSheet testId={t.id} onClose={() => setAssign(false)} />}
    </>
  );
}

function EditForm({ t, reload, forStudent }: { t: Test; reload(): Promise<void>; forStudent?: string }) {
  const { back, toast } = useShell();
  const [title, setTitle] = useState(t.title), [level, setLevel] = useState<Cefr>(t.cefr), [minutes, setMinutes] = useState(String(t.minutes));
  const [c, setC] = useState(t.content);
  const [dirty, setDirty] = useState(false);
  const [assign, setAssign] = useState(false), [del, setDel] = useState(false);
  const [audioV, setAudioV] = useState(0);
  const [busy, run] = useRun();
  const edit = (p: Partial<typeof c>) => { setC((o) => ({ ...o, ...p })); setDirty(true); };
  const qs = c.questions ?? [];
  const setQ = (i: number, p: Partial<Question>) => edit({ questions: qs.map((q, k) => (k === i ? { ...q, ...p } : q)) });
  const save = (publish: boolean) => run(async () => {
    await api("testSave", { id: t.id, title, skill: t.skill, cefr: level, minutes, content: c, publish });
    setDirty(false); toast(publish ? "Test tayyor. Endi uni uyga vazifa qilib bera olasiz." : "Qoralama saqlandi."); await reload();
  });
  const auto = t.skill === "reading" || t.skill === "listening";
  return (
    <>
      <div className="tight"><h1>{t.title}</h1><p className="mute">{SKILL[t.skill]}, {t.status === "draft" ? "qoralama: o'quvchilar ko'rmaydi" : t.status === "hidden" ? "o'quvchilardan yashirilgan" : "o'quvchilarga ochiq"}</p></div>
      {t.source === "ai" && t.status === "draft" && <p className="note warn">Bu testni AI tuzdi. Savol va javoblarni tekshirib chiqing, keyin tasdiqlang.</p>}
      {t.status === "published" && !dirty && <button className="btn full" onClick={() => setAssign(true)}>Uyga vazifa qilib berish</button>}
      <section className="card stack" style={{ gap: 16 }}>
        <label className="field">Nomi<input value={title} maxLength={200} onChange={(e) => { setTitle(e.target.value); setDirty(true); }} /></label>
        <div className="row"><label className="field grow">Daraja<select value={level} onChange={(e) => { setLevel(e.target.value as Cefr); setDirty(true); }}>{LEVELS.map((l) => <option key={l}>{l}</option>)}</select></label><label className="field grow">Vaqt (daqiqa)<input inputMode="numeric" value={minutes} onChange={(e) => { setMinutes(e.target.value); setDirty(true); }} /></label></div>
        {t.skill === "listening" && <div className="field">Audio (4 MB gacha){c.audio && <Player key={audioV} url={c.audio === "db" ? `/api/audio?test=${t.id}` : c.audio} label="Test audiosi" />}
          <label className="btn soft file">{c.audio ? "Boshqa audio tanlash" : "Audio tanlash"}<input type="file" accept="audio/*" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) void run(async () => { await upload(`/api/audio?test=${t.id}`, f); setC((o) => ({ ...o, audio: "db" })); setAudioV((v) => v + 1); toast("Audio yuklandi."); }); }} /></label></div>}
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
      <div className="stack">
        {(t.status === "draft" || dirty) && <button className="btn full" disabled={busy} onClick={() => save(true)}>{t.status === "draft" ? "Tasdiqlash" : "O'zgarishlarni saqlash"}</button>}
        {t.status === "draft" && <button className="btn plain full" disabled={busy} onClick={() => save(false)}>Qoralama sifatida saqlash</button>}
        {t.status !== "draft" && <button className="btn plain full" disabled={busy || dirty} onClick={() => run(async () => { await api("testHide", { id: t.id, hide: t.status !== "hidden" }); await reload(); })}>{t.status === "hidden" ? "O'quvchilarga ochish" : "O'quvchilardan yashirish"}</button>}
        <button className="btn danger full" onClick={() => setDel(true)}>Testni o&apos;chirish</button>
      </div>
      {assign && <AssignSheet testId={t.id} studentId={forStudent} onClose={() => setAssign(false)} />}
      {del && <Confirm title="Testni o'chirasizmi?" text="Test va u bilan berilgan uyga vazifalar o'chadi. Buni qaytarib bo'lmaydi." action="O'chirish" onClose={() => setDel(false)} onYes={async () => { await api("testDelete", { id: t.id }); toast("Test o'chirildi."); back(); }} />}
    </>
  );
}

function tomorrow() {
  const d = new Date(); d.setDate(d.getDate() + 1);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T21:00`;
}
function AssignSheet({ testId, studentId, onClose }: { testId: string; studentId?: string; onClose(): void }) {
  const { toast, tab } = useShell();
  const { data, fallback } = useData<{ id: number; name: string; students: number }[] | { groups: { id: number; name: string; students: number }[] }>("home");
  const groups = data && "groups" in data ? data.groups : undefined;
  const [group, setGroup] = useState("");
  const [due, setDue] = useState(tomorrow), [note, setNote] = useState<string[]>([]);
  const [busy, run] = useRun();
  const target = group || String(groups?.[0]?.id ?? "");
  return (
    <Sheet title="Uyga vazifa berish" onClose={onClose}>
      {!groups ? fallback : !studentId && !groups.length ? <><p>Avval guruh oching.</p><button className="btn full" onClick={() => tab("groups")}>Guruh ochish</button></> :
        <form className="stack" style={{ gap: 16 }} onSubmit={(e) => { e.preventDefault(); void run(async () => {
          await api("assign", { testId, ...(studentId ? { userId: studentId } : { groupId: target }), dueAt: new Date(due).toISOString(), note: note.join("\n") });
          toast("Uyga vazifa yuborildi."); tab("home"); }); }}>
          {studentId ? <p>Vazifa faqat shu o&apos;quvchiga yuboriladi.</p> : <label className="field">Guruh<select value={target} onChange={(e) => setGroup(e.target.value)}>{groups.map((g) => <option key={g.id} value={g.id}>{g.name} ({g.students} o&apos;quvchi)</option>)}</select></label>}
          <label className="field">Muddati<input type="datetime-local" required value={due} onChange={(e) => setDue(e.target.value)} /></label>
          <StepsInput value={note} onChange={setNote} />
          <button className="btn full" disabled={busy}>Yuborish</button>
        </form>}
    </Sheet>
  );
}

const READY = ["So'z yodlash", "Gap tuzish", "Qoidani daftarga ko'chirish", "Test yechish", "Listening", "Reading", "Writing", "Speaking"];
/** Vazifada nimalar borligi: tartib bilan, har qatorda bitta ish */
function StepsInput({ value, onChange }: { value: string[]; onChange(v: string[]): void }) {
  return <fieldset className="stack" style={{ border: 0, margin: 0, padding: 0 }}><legend style={{ fontWeight: 600, padding: 0, marginBottom: 4 }}>Vazifada nimalar bor? (ixtiyoriy)</legend>
    <p className="small mute">Bosib qo&apos;shing, keyin aniqlashtiring. O&apos;quvchi shu tartibda ko&apos;radi.</p>
    <div className="chips">{READY.map((r) => <button key={r} type="button" className="chip" disabled={value.length >= 10} onClick={() => onChange([...value.filter((x) => x.trim()), r])}>{r}</button>)}</div>
    {value.map((x, i) => <div key={i} className="row"><b className="num">{i + 1}.</b><input aria-label={`${i + 1}-ish`} maxLength={200} value={x} placeholder="Masalan: 3-unit so'zlarini yodlash" onChange={(e) => onChange(value.map((y, j) => (j === i ? e.target.value : y)))} />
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
      {open && <Sheet title="Yangi guruh" onClose={() => setOpen(false)}><form className="stack" onSubmit={(e) => { e.preventDefault(); void run(async () => { const g = await api("groupCreate", { name }); go({ name: "group", id: g.id }); }); }}>
        <label className="field">Guruh nomi<input autoFocus required maxLength={120} placeholder="Masalan: IELTS kechki guruh" value={name} onChange={(e) => setName(e.target.value)} /></label><button className="btn full" disabled={busy}>Ochish</button></form></Sheet>}
    </>
  );
}

export function Group({ id }: { id: number }) {
  const { go, back, toast } = useShell();
  const { data, fallback } = useData("group", { id });
  const home = useData("home");
  const [del, setDel] = useState(false);
  if (!data) return fallback;
  const bot = home.data?.bot, link = bot ? `https://t.me/${bot}?start=g_${data.code}` : "";
  return (
    <>
      <div className="tight"><h1>{data.name}</h1><p className="mute">{data.students.length} o&apos;quvchi. Guruh kodi: <b className="num">{data.code}</b></p></div>
      <div className="stack">
        <button className="btn full" disabled={!link} onClick={() => share(link, `"${data.name}" guruhiga qo'shiling`)}><Share2 size={18} aria-hidden />O&apos;quvchilarni taklif qilish</button>
        <button className="btn plain full" onClick={async () => toast(await copy(link || data.code) ? "Nusxalandi." : "Nusxalanmadi.")}>{link ? "Havolani nusxalash" : "Kodni nusxalash"}</button>
      </div>
      <section className="stack"><h2>O&apos;quvchilar</h2>{data.students.length ? <div className="list">{data.students.map((s: { id: string; name: string; week_seconds: number; done: number; given: number }) =>
        <Item key={s.id} title={s.name} sub={`Bu hafta: ${duration(s.week_seconds)}`} right={<span className="tag num">Vazifa {s.done}/{s.given}</span>} onClick={() => go({ name: "student", id: s.id, group: { id, name: data.name } })} />)}</div>
        : <p className="card mute">Hali hech kim qo&apos;shilmagan. Taklif havolasini yuboring.</p>}</section>
      <button className="btn danger full" onClick={() => setDel(true)}>Guruhni o&apos;chirish</button>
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
  return (
    <>
      <div className="tight"><h1>{data.name}</h1><p className="mute">Oxirgi marta {when(data.last_seen)} kirgan. So&apos;zlar: {data.words.seen} ta boshlagan, {data.words.learned} ta yodlagan.</p></div>
      <label className="field">Daraja<select value={data.level ?? ""} disabled={busy} onChange={(e) => run(async () => { await api("studentLevel", { id, level: e.target.value }); await reload(); toast("Daraja saqlandi."); })}>
        <option value="" disabled>Tanlanmagan</option>{LEVELS.map((l) => <option key={l} value={l}>{l}, {LEVEL_INFO[l].name}</option>)}</select></label>
      <Honesty id={id} d={data.independence} ai={data.ai} report={data.ai_report} reload={reload} />
      <Stats s={data.stats} target={data.target_band} onOpen={(a) => go({ name: "attempt", id: a })} />
      <button className="btn full" onClick={() => go({ name: "newTest", studentId: id, studentName: data.name })}>Xatolariga qarab qo&apos;shimcha vazifa</button>
      {group && <button className="btn danger full" onClick={() => setOut(true)}>Guruhdan chiqarish</button>}
      {group && out && <Confirm title="Guruhdan chiqarasizmi?" text={`${data.name} endi "${group.name}" guruhining vazifalarini olmaydi. Natijalari saqlanadi, havola orqali yana qo'shilishi mumkin.`} action="Chiqarish" onClose={() => setOut(false)}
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
