"use client";
import { Eye, Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cache, api, tr, upload } from "@/lib/client";
import { key } from "@/lib/i18n";
import { sayId, spoken, type Two } from "@/lib/lesson";
import { DraftError, MOST, chunks, emptyBuild, emptyForm, emptyUse, fromDraft, mark, retype, toDraft, unmark, type Block, type Draft, type DraftBuild, type DraftForm, type DraftUse, type Role, type Sign } from "@/lib/lesson-edit";
import { Formula, Preview, Say, Voice, Voices, forgetOwn, type LessonData } from "./lesson";
import { Confirm, Unsaved, useData, useRun, useShell } from "./ui";

/** Ro'yxatdagi qatorlar o'chirilganda maydonlar adashmasligi uchun har birining o'z raqami bor */
type Row<T> = T & { k: number };
let last = 0;
const row = <T,>(x: T): Row<T> => ({ ...x, k: ++last });
type Edited = Omit<Draft, "forms" | "uses" | "build"> & { forms: Row<DraftForm>[]; uses: Row<DraftUse>[]; build: Row<DraftBuild>[] };
const start = (d: LessonData): Edited => { const x = toDraft(d.lesson); return { ...x, forms: x.forms.map(row), uses: x.uses.map(row), build: x.build.map(row) }; };

const NAME: Record<Block, string> = {
  hook: key("Qiziqtiruvchi savol"), forms: key("Formula"), uses: key("Qachon ishlatiladi?"), slip: key("Ko'p uchraydigan xato"), build: key("Gap tuzish"), speak: key("Gapirish"),
};
const KINDS: [Sign, string][] = [["+", key("Darak gap (+)")], ["-", key("Inkor gap (−)")], ["?", key("So'roq gap (?)")], ["#", key("Boshqa nom")]];
const ROLES: [Role, string][] = [["s", key("Kim (ega)")], ["h", key("Yordamchi")], ["v", key("Fe'l")], ["o", key("Boshqa")]];

/* ---------- maydonlar ---------- */

function Text({ label, value, onChange, hint, long, en, max = 200 }: { label: string; value: string; onChange(v: string): void; hint?: string; long?: boolean; en?: boolean; max?: number }) {
  const p = { value, maxLength: max, lang: en ? "en" : undefined, onChange: (e: { target: { value: string } }) => onChange(e.target.value) };
  return <label className="field">{label}{long ? <textarea rows={2} style={{ minHeight: 76 }} {...p} /> : <input autoComplete="off" {...p} />}{hint && <small>{hint}</small>}</label>;
}
/** O'zbekchasi va inglizchasi. Inglizchasi bo'sh qolsa, o'zbekchasi ko'rsatiladi. */
function Both({ label, value, onChange, long, max }: { label: string; value: Two; onChange(v: Two): void; long?: boolean; max?: number }) {
  const [was] = useState(value), old = value.uz !== was.uz && !!value.en && value.en === was.en;
  return <><Text label={label} long={long} max={max} value={value.uz} onChange={(uz) => onChange({ ...value, uz })} />
    <Text label={tr("Inglizchasi (ixtiyoriy)")} en long={long} max={max} value={value.en} onChange={(en) => onChange({ ...value, en })} hint={old ? tr("O'zbekchasi o'zgardi: buni ham yangilang yoki o'chirib qo'ying.") : undefined} /></>;
}
const NEXT = { "": "h", h: "v", v: "" } as const;
/** Misol gap: so'z bosilsa, rangi almashadi */
function Example({ ex, uz, onChange }: { ex: string; uz: string; onChange(v: { ex?: string; tr?: string }): void }) {
  const m = unmark(ex), at = chunks(m.text), name = { "": tr("rangsiz"), h: tr("yordamchi so'z"), v: tr("fe'l") };
  return <><Text label={tr("Misol gap, inglizcha")} en value={m.text} onChange={(v) => onChange({ ex: mark(retype(m, v)) })} />
    {at.length > 0 && <div className="paint" lang="en">{at.map((c) => { const word = m.text.slice(c.at, c.end), role = m.roles[c.at] ?? "";
      return <button type="button" key={c.at} className={role} aria-label={`${word}: ${name[role]}`} onClick={() => onChange({ ex: mark({ ...m, roles: m.roles.map((r, i) => (i >= c.at && i < c.end ? NEXT[role] : r)) }) })}>{word}</button>; })}</div>}
    <Text label={tr("Misolning tarjimasi")} value={uz} onChange={(v) => onChange({ tr: v })} /></>;
}
const Paint = () => <p className="small mute">{tr("Misoldagi so'zni bossangiz, rangi almashadi: sariq yordamchi so'z, pushti fe'l.")}</p>;
const Head = ({ title, drop, onDrop }: { title: string; drop: string; onDrop(): void }) => <div className="row between"><h3>{title}</h3><button type="button" className="icon-btn" aria-label={drop} onClick={onDrop}><Trash2 size={18} aria-hidden /></button></div>;
const Add = ({ text, onClick }: { text: string; onClick(): void }) => <button type="button" className="btn soft full" onClick={onClick}><Plus size={18} aria-hidden />{text}</button>;

function FormulaFields({ f, n, onChange, onDrop }: { f: DraftForm; n: number; onChange(p: Partial<DraftForm>): void; onDrop(): void }) {
  const part = (i: number, p: [Role, string]) => onChange({ parts: f.parts.map((x, k) => (k === i ? p : x)) }), seen = f.parts.filter(([, t]) => t.trim());
  return <div className="stack edit-row"><Head title={tr("{n}-formula", { n })} drop={tr("{n}-formulani o'chirish", { n })} onDrop={onDrop} />
    {seen.length > 0 && <Formula f={{ parts: seen }} />}
    <label className="field">{tr("Turi")}<select value={f.kind} onChange={(e) => onChange({ kind: e.target.value as Sign })}>{KINDS.map(([k, t]) => <option key={k} value={k}>{tr(t)}</option>)}</select></label>
    {f.kind === "#" && <Both label={tr("Formula nomi")} max={40} value={f.tab} onChange={(tab) => onChange({ tab })} />}
    <div className="field">{tr("Formula bo'laklari")}{f.parts.map(([r, t], i) => <div key={i} className={`part ${r}`}>
      <select aria-label={tr("{n}-bo'lak turi", { n: i + 1 })} value={r} onChange={(e) => part(i, [e.target.value as Role, t])}>{ROLES.map(([k, x]) => <option key={k} value={k}>{tr(x)}</option>)}</select>
      <input aria-label={tr("{n}-bo'lak", { n: i + 1 })} maxLength={60} autoComplete="off" value={t} onChange={(e) => part(i, [r, e.target.value])} />
      <button type="button" className="icon-btn" aria-label={tr("{n}-bo'lakni o'chirish", { n: i + 1 })} onClick={() => onChange({ parts: f.parts.filter((_, k) => k !== i) })}><Trash2 size={18} aria-hidden /></button></div>)}</div>
    {f.parts.length < MOST.parts && <button type="button" className="link small" onClick={() => onChange({ parts: [...f.parts, ["o", ""]] })}><Plus size={16} aria-hidden />{tr("Bo'lak qo'shish")}</button>}
    <Example ex={f.ex} uz={f.tr} onChange={onChange} /></div>;
}

/* ---------- ovoz ---------- */

function VoiceRow({ test, text, ready }: { test: string; text: string; ready: boolean }) {
  const { toast } = useShell(), id = sayId(text);
  const [has, setHas] = useState(ready), [mine, setMine] = useState(false), [busy, run] = useRun();
  const save = (b: Blob) => { setMine(true); void run(async () => {
    try { await upload(`/api/say?test=${encodeURIComponent(test)}&id=${id}`, b); } catch (e) { setMine(false); throw e; }
    forgetOwn(id); cache.clear(); setHas(true); toast(tr("Ovoz saqlandi.")); }); };
  return <div className="stack edit-row" aria-busy={busy}><div className="row between" style={{ alignItems: "flex-start" }}><p className="ex" lang="en">{text}</p><span className={`tag ${has ? "good" : "warn"}`}>{has ? tr("Ovozi bor") : tr("Ovozi yo'q")}</span></div>
    <div className="row">{has && !mine && <Voices value={{ [id]: true }}><Say text={text} /></Voices>}<div className="grow"><Voice max={20} tight label={has ? tr("Qayta yozish") : tr("Ovoz yozish")} onBlob={save} /></div></div></div>;
}
function VoiceList({ d }: { d: LessonData }) {
  const all = d.lesson ? spoken(d.lesson).filter((s) => sayId(s) in d.voices) : [];
  if (!all.length) return null;
  return <section className="card stack"><h2>{tr("Yangi gaplar ovozi")}</h2>
    <p className="small mute">{tr("Bu gaplarning tayyor ovozi yo'q. Mikrofonni bosib, gapni o'zingiz o'qing: o'quvchi sizning ovozingizni eshitadi. Yozmasangiz, Android telefonlarda bu gap ovozsiz chiqadi.")}</p>
    {all.map((s) => <VoiceRow key={s} test={d.id} text={s} ready={d.voices[sayId(s)]} />)}</section>;
}

/* ---------- ekran ---------- */

export function LessonEdit({ id }: { id: string }) {
  const { data, fallback, reload } = useData<LessonData>("lesson", { id });
  const [v, setV] = useState(0);
  return data ? <Fields key={v} d={data} onSaved={async () => { await reload(); setV((n) => n + 1); window.scrollTo(0, 0); }} /> : fallback;
}

function Fields({ d, onSaved }: { d: LessonData; onSaved(): Promise<void> }) {
  const { back, hold, toast } = useShell();
  const [x, setX] = useState(() => start(d)), [dirty, setDirty] = useState(false), [open, setOpen] = useState<Partial<Record<Block, boolean>>>({});
  const [err, setErr] = useState<{ block: Block; text: string }>(), [see, setSee] = useState<LessonData>(), [ask, setAsk] = useState(false), [busy, run] = useRun(), y = useRef(0);
  const put = (p: Partial<Edited>) => { setX((o) => ({ ...o, ...p })); setDirty(true); setErr(undefined); };
  const at = <K extends "forms" | "uses" | "build">(name: K, k: number, p: object) => put({ [name]: x[name].map((r) => (r.k === k ? { ...r, ...p } : r)) } as Partial<Edited>);
  const drop = (name: "forms" | "uses" | "build", k: number) => put({ [name]: (x[name] as Row<object>[]).filter((r) => r.k !== k) } as Partial<Edited>);
  /** Maydonlardan dars yig'adi. Xato bo'lsa, o'sha qism ochiladi. */
  const make = () => {
    try { return fromDraft(x); } catch (e) {
      if (!(e instanceof DraftError)) throw e;
      setErr({ block: e.block, text: tr(e.text, e.vars) }); setOpen((o) => ({ ...o, [e.block]: true }));
      setTimeout(() => document.getElementById(`dars-${e.block}`)?.scrollIntoView({ block: "start" }), 60);
    }
  };
  const save = () => { if (make()) void run(async () => { await api("lessonSave", { id: d.id, draft: x }); setDirty(false); toast(tr("Dars saqlandi.")); await onSaved(); }); };
  const look = () => {
    const l = make(); if (!l) return;
    const old = new Set(d.lesson ? spoken(d.lesson) : []); y.current = window.scrollY;
    setSee({ ...d, id: `${d.id}#${Date.now()}`, lesson: l, voices: Object.fromEntries(spoken(l).map((s) => [s, sayId(s)]).filter(([s, i]) => i in d.voices || !old.has(s)).map(([, i]) => [i, !!d.voices[i]])) });
    window.scrollTo(0, 0);
  };
  const shut = () => { setSee(undefined); setTimeout(() => window.scrollTo(0, y.current), 0); };
  useEffect(() => (see ? hold(() => shut()) : undefined), [see, hold]);

  const sub: Record<Block, string> = {
    hook: x.hook.ask.uz, forms: x.forms.length ? tr("{n} ta formula", { n: x.forms.length }) : "", uses: x.uses.length ? tr("{n} ta holat", { n: x.uses.length }) : "", slip: x.slip.wrong, build: x.build.length ? tr("{n} ta gap", { n: x.build.length }) : "", speak: x.speak.uz,
  };
  const part = (b: Block, body: ReactNode) => <details id={`dars-${b}`} className="card fold" style={{ scrollMarginTop: 12 }} open={!!open[b]} onToggle={(e) => { const on = e.currentTarget.open; setOpen((o) => (!!o[b] === on ? o : { ...o, [b]: on })); }}>
    <summary>{tr(NAME[b])}<span className="small mute" style={{ display: "block", fontWeight: 400 }}>{sub[b] || tr("Bo'sh: darsda chiqmaydi")}</span></summary>
    {open[b] && <div className="stack" style={{ padding: "4px 16px 16px", gap: 16 }}>{err?.block === b && <p className="note bad" role="alert">{err.text}</p>}{body}</div>}</details>;

  return <>
    {see && <Preview key={see.id} d={see} onClose={shut} />}
    <div className="stack" style={{ gap: 20, display: see ? "none" : undefined }}>
      <div className="tight"><h1>{tr("Darsni tahrirlash")}</h1><p className="mute">{tr(d.title)}, {d.level}</p></div>
      <p className="note">{tr("Qismni ochib, matnini o'zgartiring. Butunlay bo'sh qoldirgan qismingiz darsda chiqmaydi.")}</p>
      {!dirty && <VoiceList d={d} />}
      <div className="stack">
        {part("hook", <>
          <Both label={tr("Savol")} long max={240} value={x.hook.ask} onChange={(v) => put({ hook: { ...x.hook, ask: v } })} />
          <Text label={tr("To'g'ri javob")} en value={x.hook.answer} onChange={(answer) => put({ hook: { ...x.hook, answer } })} />
          {[0, 1, 2].map((i) => <Text key={i} label={i ? tr("{n}-noto'g'ri variant (ixtiyoriy)", { n: i + 1 }) : tr("{n}-noto'g'ri variant", { n: 1 })} en value={x.hook.wrong[i] ?? ""} onChange={(v) => put({ hook: { ...x.hook, wrong: [0, 1, 2].map((k) => (k === i ? v : x.hook.wrong[k] ?? "")) } })} />)}
          <Both label={tr("Nega shunday? (ixtiyoriy)")} long max={240} value={x.hook.why} onChange={(why) => put({ hook: { ...x.hook, why } })} /></>)}
        {part("forms", <><Paint />{x.forms.map((f, i) => <FormulaFields key={f.k} f={f} n={i + 1} onChange={(p) => at("forms", f.k, p)} onDrop={() => drop("forms", f.k)} />)}
          {x.forms.length < MOST.forms && <Add text={tr("Formula qo'shish")} onClick={() => put({ forms: [...x.forms, row(emptyForm())] })} />}</>)}
        {part("uses", <><Paint />{x.uses.map((u, i) => <div key={u.k} className="stack edit-row"><Head title={tr("{n}-holat", { n: i + 1 })} drop={tr("{n}-holatni o'chirish", { n: i + 1 })} onDrop={() => drop("uses", u.k)} />
          <Both label={tr("Qachon ishlatiladi?")} max={120} value={u} onChange={({ uz, en }) => at("uses", u.k, { uz, en })} /><Example ex={u.ex} uz={u.tr} onChange={(p) => at("uses", u.k, p)} /></div>)}
          {x.uses.length < MOST.uses && <Add text={tr("Holat qo'shish")} onClick={() => put({ uses: [...x.uses, row(emptyUse())] })} />}</>)}
        {part("slip", <><Text label={tr("Xato gap")} en value={x.slip.wrong} onChange={(wrong) => put({ slip: { ...x.slip, wrong } })} />
          <Text label={tr("To'g'ri gap")} en value={x.slip.right} onChange={(right) => put({ slip: { ...x.slip, right } })} />
          <Both label={tr("Nega xato? (ixtiyoriy)")} long max={240} value={x.slip.why} onChange={(why) => put({ slip: { ...x.slip, why } })} /></>)}
        {part("build", <>{x.build.map((b, i) => <div key={b.k} className="stack edit-row"><Head title={tr("{n}-gap", { n: i + 1 })} drop={tr("{n}-gapni o'chirish", { n: i + 1 })} onDrop={() => drop("build", b.k)} />
          <Text label={tr("O'zbekcha gap")} value={b.uz} onChange={(uz) => at("build", b.k, { uz })} />
          <Text label={tr("Inglizcha javobi")} en value={b.answer} onChange={(answer) => at("build", b.k, { answer })} />
          <Text label={tr("Ortiqcha so'zlar, vergul bilan (ixtiyoriy)")} en value={b.extra} onChange={(extra) => at("build", b.k, { extra })} hint={tr("O'quvchini o'ylantiradigan bir-ikki so'z, masalan: is, was")} />
          <Text label={tr("Boshqa to'g'ri tartibi (ixtiyoriy)")} en max={620} value={b.other} onChange={(other) => at("build", b.k, { other })} hint={tr("Shu so'zlar boshqa tartibda ham to'g'ri bo'lsa, o'sha gapni yozing.")} long={b.other.includes("\n")} /></div>)}
          {x.build.length < MOST.build && <Add text={tr("Gap qo'shish")} onClick={() => put({ build: [...x.build, row(emptyBuild())] })} />}</>)}
        {part("speak", <><Both label={tr("O'quvchiga savol")} long max={240} value={x.speak} onChange={({ uz, en }) => put({ speak: { ...x.speak, uz, en } })} />
          <Text label={tr("Namuna javob, inglizcha")} en long max={400} value={x.speak.sample} onChange={(sample) => put({ speak: { ...x.speak, sample } })} /></>)}
      </div>
      {d.edited && !dirty && <button className="link" onClick={() => setAsk(true)}>{d.builtin ? tr("Darsni asl holiga qaytarish") : tr("Darsni olib tashlash")}</button>}
      {dirty && <div className="row float"><button className="btn plain grow" onClick={look}><Eye size={18} aria-hidden />{tr("Ko'rib chiqish")}</button><button className="btn grow" disabled={busy} onClick={save}>{tr("Saqlash")}</button></div>}
      {ask && <Confirm title={d.builtin ? tr("Asl holiga qaytarasizmi?") : tr("Darsni olib tashlaysizmi?")} text={d.builtin ? tr("Dars matniga kiritgan o'zgarishlaringiz va yozgan ovozlaringiz o'chadi. Video o'zgarmaydi.") : tr("Dars matni va yozgan ovozlaringiz o'chadi. Test savollari va video qoladi.")} action={d.builtin ? tr("Asl holiga qaytarish") : tr("Olib tashlash")}
        onClose={() => setAsk(false)} onYes={async () => { await api("lessonSave", { id: d.id, reset: true }); toast(d.builtin ? tr("Dars asl holiga qaytdi.") : tr("Dars olib tashlandi.")); if (d.builtin) await onSaved(); else back(); }} />}
      <Unsaved when={dirty} />
    </div></>;
}
