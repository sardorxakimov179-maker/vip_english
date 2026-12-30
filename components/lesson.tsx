"use client";
import { ArrowRight, ChevronLeft, Mic, Play, RotateCcw, Snail, Square, Volume2 } from "lucide-react";
import { Fragment, createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { louder, meter, openMic, recorder } from "@/lib/audio";
import { api, buzz, media, openLink, pick, tr, usePrefs } from "@/lib/client";
import { key } from "@/lib/i18n";
import { plain, sayId, sayUrl, type Form, type LessonText, type Video } from "@/lib/lesson";
import type { Cefr } from "@/lib/levels";
import { Mascot, Meter, confetti, sparks } from "./fx";
import { LevelChips, Seg, Slide, setKept, useData, useKept, useRun, useShell } from "./ui";

export interface LessonData {
  id: string; title: string; level: Cefr; minutes: number; questions: number; rule: string; lesson: LessonText | null; video: Video | null;
  /** Tayyor ovozi yo'q gaplar: o'qituvchi ovoz yozgan bo'lsa true */
  voices: Record<string, boolean>;
  /** Dars matnini o'qituvchi yozgan; tayyori ham bor */
  edited: boolean; builtin: boolean;
  /** O'qituvchi tayyor videoni almashtirgan yoki olib tashlagan */
  changed: boolean; done: boolean; assignment: number | null;
}

/* ---------- ovoz ---------- */

let now: { stop(): void; off(): void } | undefined;
const hush = () => { const x = now; now = undefined; x?.stop(); x?.off(); };
/** O'qituvchi yozgan ovozlar: ruxsat bilan yuklanadi, shuning uchun oldindan olib turiladi */
const own = new Map<string, Promise<string>>();
const fetchOwn = (id: string) => {
  const has = own.get(id); if (has) return has;
  const p = media(`/api/say?id=${id}`).then((b) => URL.createObjectURL(b)); p.catch(() => own.delete(id)); own.set(id, p); return p;
};
/** Ovoz qayta yozildi: eskisi boshqa eshitilmasin */
export const forgetOwn = (id: string) => { own.delete(id); };
const OWN = "own:", PHONE = "phone:";
/** `src`: audio manzili, own: o'qituvchi yozgan ovoz, phone: gapni telefonning o'zi o'qiydi */
function play(src: string, off: () => void, slow?: boolean) {
  hush();
  const me = { stop() {}, off }, end = () => { if (now === me) hush(); }; now = me;
  if (src.startsWith(PHONE)) {
    const u = new SpeechSynthesisUtterance(src.slice(PHONE.length)); u.lang = "en-US"; u.rate = slow ? .6 : .9; u.onend = u.onerror = end;
    me.stop = () => { u.onend = u.onerror = null; speechSynthesis.cancel(); }; speechSynthesis.speak(u); return;
  }
  const el = new Audio(), go = (url: string) => { if (now !== me) return; el.src = url; el.playbackRate = slow ? .7 : 1; el.play().catch(end); };
  me.stop = () => el.pause(); el.onended = end; el.onerror = end;
  if (src.startsWith(OWN)) fetchOwn(src.slice(OWN.length)).then(go, end); else go(src);
}
/** Ekrandagi gaplardan qaysilarining tayyor ovozi yo'qligi */
export const Voices = createContext<Record<string, boolean>>({});
/** Gapning ovozi. Android'dagi Telegram gapni o'zi o'qiy olmaydi: unda yozilmagan ovoz o'rniga hech narsa chiqmaydi (null). */
function useSay() {
  const v = useContext(Voices);
  return (text: string) => { const id = sayId(text), rec = v[id]; return rec === undefined ? sayUrl(text) : rec ? OWN + id : "speechSynthesis" in window ? PHONE + plain(text) : null; };
}
function Sound({ url, label, slow, children }: { url: string; label: string; slow?: boolean; children?: ReactNode }) {
  const [on, setOn] = useState(false);
  useEffect(() => { if (url.startsWith(OWN)) fetchOwn(url.slice(OWN.length)).catch(() => {}); }, [url]);
  return <button type="button" className={`say${on ? " on" : ""}`} aria-label={label} onClick={() => { if (on) return hush(); setOn(true); play(url, () => setOn(false), slow); }}>{children ?? <Volume2 size={20} aria-hidden />}</button>;
}
export function Say({ text, slow }: { text: string; slow?: boolean }) {
  const src = useSay()(text);
  return src && <Sound key={src} url={src} slow={slow} label={slow ? tr("Sekin eshitish") : tr("Eshitish")}>{slow && <Snail size={20} aria-hidden />}</Sound>;
}

/** Ovoz yozib, o'zini eshitish. O'quvchining yozuvi faqat telefonda turadi, serverga yuborilmaydi.
 *  `tight`: joy tor, qayta yozish tugmasida faqat belgi qoladi. `onBlob`: o'qituvchi darsdagi gapni yozyapti, ovoz saqlanadi. */
export function Voice({ max, tight, label, onBlob }: { max: number; tight?: boolean; label?: string; onBlob?(b: Blob): void }) {
  const { toast } = useShell();
  const [on, setOn] = useState(false), [url, setUrl] = useState<string>(), [left, setLeft] = useState(max), [level, setLevel] = useState(0);
  const mr = useRef<MediaRecorder>(undefined), clean = useRef<() => void>(undefined), made = useRef<string>(undefined), gone = useRef(false), lock = useRef(false);
  const stop = () => { if (mr.current?.state === "recording") mr.current.stop(); };
  useEffect(() => { gone.current = false; return () => { gone.current = true; stop(); clean.current?.(); if (made.current) URL.revokeObjectURL(made.current); }; }, []);
  const start = async () => {
    if (lock.current) return;
    lock.current = true; hush();
    try {
      const stream = await openMic();
      if (gone.current) { stream.getTracks().forEach((t) => t.stop()); return; }
      const r = recorder(stream), parts: Blob[] = [], end = Date.now() + max * 1000;
      const quiet = meter(stream, (v) => setLevel(v < 0 ? 0 : Math.min(1, Math.sqrt(v) * 2)));
      const t = setInterval(() => { const l = Math.ceil((end - Date.now()) / 1000); setLeft(Math.max(0, l)); if (l <= 0) stop(); }, 250);
      clean.current = () => { clearInterval(t); quiet(); stream.getTracks().forEach((x) => x.stop()); clean.current = undefined; };
      r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
      r.onstop = async () => {
        clean.current?.(); if (gone.current) return;
        setOn(false);
        const b = await louder(new Blob(parts, { type: r.mimeType })), u = URL.createObjectURL(b);
        if (gone.current) return URL.revokeObjectURL(u);
        onBlob?.(b);
        if (made.current) URL.revokeObjectURL(made.current);
        made.current = u; setUrl(u);
      };
      mr.current = r; r.start(1000); setLeft(max); setOn(true);
    } catch (e) { clean.current?.(); setOn(false); toast((e as Error).name === "NotAllowedError" ? tr("Mikrofonga ruxsat berilmadi. Ovoz yozmasdan, baland ovozda aytib ko'ring.") : tr("Bu telefonda ovoz yozib bo'lmadi. Baland ovozda aytib ko'ring.")); }
    finally { lock.current = false; }
  };
  return <div className="stack" style={{ gap: 8 }}>
    <div className="row">
      <button type="button" className={`btn sm${tight && url && !on ? "" : " grow"}${on ? " danger" : " soft"}`} aria-label={tight && url && !on ? tr("Yana aytish") : undefined} onClick={() => (on ? stop() : void start())}>{on ? <><Square size={16} aria-hidden />{tr("To'xtatish")} <span className="num">{left}</span></> : <><Mic size={18} aria-hidden />{!url ? label ?? tr("Aytish") : !tight && tr("Yana aytish")}</>}</button>
      {url && !on && <Sound key={url} url={url} label={tr("Ovozimni eshitish")}><span className="row small" style={{ gap: 6 }}><Play size={18} aria-hidden />{tr("Ovozim")}</span></Sound>}
    </div>
    {on && <Meter fast value={level * 100} color="var(--good)" />}</div>;
}

/* ---------- formula ---------- */

/** Misoldagi yordamchi so'z va fe'l rangi formuladagi bilan bir xil */
const Rich = ({ s }: { s: string }) => <span lang="en">{s.split(/(\*[^*]+\*|_[^_]+_)/).map((x, i) => (x[0] === "*" || x[0] === "_") && x.length > 2 ? <mark key={i} className={x[0] === "*" ? "h" : "v"}>{x.slice(1, -1)}</mark> : x)}</span>;
const Line = ({ ex, uz }: { ex: string; uz: string }) => <div className="line"><div className="tight grow"><p className="ex"><Rich s={ex} /></p><p className="small mute">{uz}</p></div><Say text={ex} /></div>;

export function Formula({ f }: { f: Pick<Form, "parts"> }) {
  const en = usePrefs().lang === "en";
  return <p className="formula" lang="en">{f.parts.map(([role, text, tr2], i) => <Fragment key={i}>{i > 0 && text !== "→" && f.parts[i - 1][1] !== "→" && <i>+</i>}
    {text === "→" ? <ArrowRight size={18} aria-label={tr("aylanadi")} /> : <span className={role}>{en ? tr2 ?? text : text}</span>}</Fragment>)}</p>;
}

const SIGN = { "+": key("Darak"), "-": key("Inkor"), "?": key("So'roq") };
const label = (f: Form) => (f.tab ? pick(f.tab) : tr(SIGN[f.sign!]));
function groups(forms: Form[]) {
  const out: { name: string; sign?: Form["sign"]; forms: Form[] }[] = [];
  for (const f of forms) { const name = label(f), g = out.find((x) => x.name === name); if (g) g.forms.push(f); else out.push({ name, sign: f.sign, forms: [f] }); }
  return out;
}
const Sign = ({ s }: { s?: Form["sign"] }) => s ? <b className={`sign ${s === "+" ? "good" : s === "-" ? "bad" : "ask"}`} aria-hidden>{s === "-" ? "−" : s}</b> : null;

/** Hamma formulalar ixcham ro'yxatda */
export const FormulaList = ({ forms, full }: { forms: Form[]; full?: boolean }) => <div className="stack" style={{ gap: 16 }}>{groups(forms).map((g) => <div key={g.name} className="stack" style={{ gap: 8 }}>
  <h3 className="row" style={{ gap: 8 }}><Sign s={g.sign} />{g.name}</h3>{g.forms.map((f) => <div key={f.ex} className="stack" style={{ gap: 6 }}><Formula f={f} />{full ? <Line ex={f.ex} uz={f.tr} /> : <p className="small mute"><Rich s={f.ex} /></p>}</div>)}</div>)}</div>;

const HINT = { s: key("kim (ega)"), h: key("yordamchi so'z"), v: key("fe'l") };
function Legend({ forms }: { forms: Form[] }) {
  const text = forms.flatMap((f) => f.parts.map((p) => p[1])).join(" ");
  return <div className="legend small mute">{(["s", "h", "v"] as const).filter((r) => forms.some((f) => f.parts.some((p) => p[0] === r))).map((r) => <span key={r}><i className={r} aria-hidden />{tr(HINT[r])}</span>)}
    {/V2/.test(text) && <span><b>V2</b> {tr("o'tgan zamon shakli")}: <span lang="en">went</span></span>}{/V3/.test(text) && <span><b>V3</b> {tr("uchinchi shakl")}: <span lang="en">gone</span></span>}</div>;
}

/** Testdagi qoida: uzun matn o'rniga formula, to'liq qoida bosilganda ochiladi */
export function Rule({ id, text }: { id: string; text: string }) {
  const { data, error } = useData<LessonData>("lesson", { id }, true);
  if (!data && (!error || !text)) return null;
  const forms = data?.lesson?.forms.length ? data.lesson.forms : undefined;
  if (!forms && !text) return null;
  return <details className="card" open><summary><b>{forms ? tr("Formula") : tr("Qoida")}</b></summary>
    <div className="stack" style={{ marginTop: 12, gap: 16 }}>{forms ? <><FormulaList forms={forms} />{text && <Full text={text} />}</> : <div className="passage">{text}</div>}</div></details>;
}
const Full = ({ text }: { text: string }) => <details><summary className="small"><b>{tr("Batafsil qoida")}</b></summary><div className="passage" style={{ marginTop: 8, fontSize: 16 }}>{text}</div></details>;

/** Darajadagi hamma formulalar: istagan payt qarab olish uchun */
export function Formulas({ level: init }: { level: Cefr }) {
  const [level, setLevel] = useKept<Cefr>("formulas-level", init);
  const { data, fallback } = useData<{ id: string; title: string; forms: Form[]; voices: Record<string, boolean> }[]>("formulas", { level }, true);
  return <><div className="stack"><h1>{tr("Formulalar")}</h1><LevelChips value={level} onChange={setLevel} /></div>
    {!data ? fallback : <div className="stack" key={level}>{data.map((t, i) => <details key={t.id} className="card"><summary><b><span className="num">{i + 1}.</span> {tr(t.title)}</b></summary><div style={{ marginTop: 14 }}><Voices value={t.voices}><FormulaList forms={t.forms} full /></Voices></div></details>)}</div>}</>;
}

/* ---------- topshiriqlar ---------- */

function Choice({ options, answer, why, onDone }: { options: string[]; answer: string; why: string; onDone(ok: boolean): void }) {
  const [got, setGot] = useState<string>();
  const choose = (o: string, el: Element) => { if (got) return; const ok = o === answer; setGot(o); buzz(ok ? "success" : "error"); if (ok) sparks(el); onDone(ok); };
  return <><div className="stack" role="group" aria-label={tr("Variantlar")}>{options.map((o) => <button key={o} lang="en" className={`opt card${got ? (o === answer ? " right" : o === got ? " wrong" : "") : ""}`} disabled={!!got} onClick={(e) => choose(o, e.currentTarget)}>{o}</button>)}</div>
    {got && <p className={`note ${got === answer ? "good" : "warn"}`} role="status"><b>{got === answer ? tr("To'g'ri!") : tr("Xato.")}</b> {why}</p>}</>;
}

/** So'zlarni bosib gap tuzish. Xato bo'lsa, to'g'ri boshlangan qismi qoladi, ikkinchi xatodan keyin javobi ko'rsatiladi. */
function Build({ b, onDone }: { b: LessonText["build"][number]; onDone(ok: boolean): void }) {
  const [used, setUsed] = useState<number[]>([]), [tries, setTries] = useState(0), [state, setState] = useState<"" | "right" | "wrong">(""), [msg, setMsg] = useState("");
  const box = useRef<HTMLDivElement>(null), end = b.answers[0].slice(-1), answers = b.answers.map((a) => a.slice(0, -1).split(" "));
  const text = used.map((i) => b.words[i]), src = useSay()(b.answers[0]), listen = () => { if (src) play(src, () => {}); };
  const check = () => {
    const best = answers.map((a) => { let n = 0; while (n < text.length && a[n] === text[n]) n++; return { n, full: n === a.length && n === text.length }; }).sort((x, y) => Number(y.full) - Number(x.full) || y.n - x.n)[0];
    if (best.full) { setState("right"); setMsg(""); buzz("success"); sparks(box.current); listen(); return onDone(tries === 0); }
    buzz("error"); setTries(tries + 1);
    if (tries) { setState("wrong"); listen(); return onDone(false); }
    setUsed(used.slice(0, best.n)); setMsg(best.n ? tr("Shu yergacha to'g'ri. Davomini qayta tuzing.") : tr("Boshidan tuzing. Birinchi so'z katta harf bilan yozilgan."));
  };
  return <>
    <h1 style={{ fontSize: 24 }}>{b.uz}</h1>
    <div key={tries} ref={box} className={`slot${state ? ` ${state}` : tries ? " wrong again" : ""}`} lang="en" aria-label={tr("Tuzilgan gap")} aria-live="polite">{state === "wrong" ? b.answers[0] : state === "right" ? `${text.join(" ")}${end}` : used.length
      ? used.map((i) => <button type="button" key={i} className="word" onClick={() => { buzz("tick"); setUsed(used.filter((x) => x !== i)); }}>{b.words[i]}</button>) : <span className="mute small">{tr("So'zlarni tartib bilan bosing")}</span>}</div>
    {!state ? <><div className="bank" lang="en">{b.words.map((w, i) => <button type="button" key={i} className="word" disabled={used.includes(i)} onClick={() => { buzz("tick"); setMsg(""); setUsed([...used, i]); }}>{w}</button>)}</div>
      {msg && <p className="note warn" role="status">{msg}</p>}<button className="btn full float" disabled={used.length < 2} onClick={check}>{tr("Tekshirish")}</button></>
      : <div className={`note row between ${state === "right" ? "good" : "warn"}`} role="status"><b>{state === "right" ? tr("To'g'ri!") : tr("To'g'ri javob yuqorida. Eshitib, takrorlang.")}</b><Say text={b.answers[0]} /></div>}</>;
}

function VideoCard({ v, title, onOpen }: { v: Video; title: string; onOpen(): void }) {
  const [on, setOn] = useState(false);
  return <div className="stack">
    <div className="video">{on ? <iframe src={`https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&playsinline=1&rel=0&cc_load_policy=1`} title={v.title ?? title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
      : <button type="button" onClick={() => { hush(); setOn(true); onOpen(); }}><span className="go" aria-hidden><Play size={30} fill="currentColor" /></span><b lang={v.lang}>{v.title ?? title}</b><span className="small">{[v.by, v.lang && (v.lang === "uz" ? tr("O'zbekcha") : tr("Inglizcha"))].filter(Boolean).join(" · ") || "YouTube"}</span></button>}</div>
    <button className="link small" onClick={() => { onOpen(); openLink(`https://www.youtube.com/watch?v=${v.id}`); }}>{tr("Ochilmasa, YouTube'da ko'rish")}</button></div>;
}

/* ---------- dars ---------- */

/** Darsda bor qismlar: o'qituvchi bo'sh qoldirgani chiqmaydi */
type Kind = "hook" | "forms" | "uses" | "video" | "slip" | "build" | "repeat" | "speak" | "end";
function stepsOf({ lesson: l, video }: LessonData): [Kind, number][] {
  const one = (k: Kind, has: unknown): [Kind, number][] => (has ? [[k, 0]] : []);
  return [...one("hook", l?.hook), ...one("forms", l?.forms.length), ...one("uses", l?.uses.length), ...one("video", video), ...one("slip", l?.slip),
    ...(l?.build ?? []).map((_, i): [Kind, number] => ["build", i]), ...one("repeat", l?.uses.length), ...one("speak", l?.speak), ["end", 0]];
}

/** Testdan oldingi qisqa dars. `preview`: o'qituvchi ko'ryapti. */
export function Lesson({ id, assignment, preview }: { id: string; assignment?: number; preview?: boolean }) {
  const { data, fallback } = useData<LessonData>("lesson", { id }, true);
  // O'qituvchi darsni o'zgartirgan bo'lsa, saqlab qo'yilgan eskisi o'rniga yangisi boshidan chiziladi
  return data ? <Voices value={data.voices}><Cards key={JSON.stringify([data.lesson, data.video])} d={data} assignment={assignment} preview={preview} /></Voices> : fallback;
}

/** Saqlanmagan darsni ko'rib chiqish */
export const Preview = ({ d, onClose }: { d: LessonData; onClose(): void }) => <Voices value={d.voices}><Cards d={d} preview onClose={onClose} /></Voices>;

function Cards({ d, assignment, preview, onClose }: { d: LessonData; assignment?: number; preview?: boolean; onClose?(): void }) {
  const { go, back } = useShell(), spot = `lesson-${d.id}`;
  const [all] = useState(() => stepsOf(d)), last = all.length - 1;
  const [i, setI] = useKept<number>(spot, d.done && !preview ? last : 0), [tab, setTab] = useState(0);
  const [marks, setMarks] = useKept<Record<number, boolean>>(`${spot}-marks`, {}), [fresh, setFresh] = useState(false);
  const [busy, run] = useRun();
  // Darsga ketgan vaqt: ekran ochiq va oxirgi 90 soniyada harakat bor. Video ko'rilayotganda ham sanaladi.
  const spent = useRef(0), touched = useRef(0), film = useRef(false);
  const log = useCallback(async (done = false, leaving = false) => {
    const s = spent.current; if (preview || (!done && s < 5)) return;
    spent.current = 0;
    try { await api("lessonDone", { id: d.id, seconds: s, done }, leaving); } catch { spent.current += s; }
  }, [d.id, preview]);
  useEffect(() => {
    const touch = () => { touched.current = Date.now(); }, evs = ["pointerdown", "keydown", "scroll"] as const;
    touch(); evs.forEach((e) => addEventListener(e, touch, { passive: true }));
    const t = setInterval(() => { if (document.visibilityState === "visible" && (film.current || Date.now() - touched.current < 90000)) spent.current++; }, 1000);
    const hide = () => { if (document.visibilityState === "hidden") { hush(); void log(false, true); } };
    document.addEventListener("visibilitychange", hide);
    return () => { clearInterval(t); evs.forEach((e) => removeEventListener(e, touch)); document.removeEventListener("visibilitychange", hide); hush(); void log(false, true); };
  }, [log]);

  const at = Math.min(i, last), [kind, n] = all[at], l = d.lesson!, quiz = kind === "hook" || kind === "slip" || kind === "build", open = !quiz || at in marks;
  const forms = d.lesson ? groups(l.forms) : [], [slip] = useState(() => (d.lesson?.slip ? [d.lesson.slip.right, d.lesson.slip.wrong].sort() : []));
  const move = (to: number) => { hush(); film.current = false; setTab(0); setI(to); window.scrollTo(0, 0); if (to === last) { setFresh(true); void log(true); const got = Object.values(marks); if (got.filter(Boolean).length >= Math.max(1, got.length * .8)) confetti(); } };
  const next = () => { if (kind === "forms" && tab < forms.length - 1) { hush(); setTab(tab + 1); window.scrollTo(0, 0); } else move(at + 1); };
  const mark = (ok: boolean) => { if (!(at in marks)) setMarks({ ...marks, [at]: ok }); };
  const test = () => preview ? (onClose ?? back)() : run(async () => {
    await log(at === last);
    const { id: a } = await api<{ id: number }>("start", { testId: d.id, assignmentId: assignment ?? d.assignment ?? undefined });
    setKept(spot, last); back(); go({ name: "attempt", id: a });
  });
  const again = () => { setMarks({}); setFresh(false); setTab(0); setI(0); window.scrollTo(0, 0); };
  const score = Object.values(marks), good = score.filter(Boolean).length;

  return <>
    <div className="top"><div className="row" style={{ gap: 8, minHeight: 44 }}>
      {at > 0 && at < last && <button className="icon-btn" style={{ marginLeft: -10 }} aria-label={tr("Oldingi sahifa")} onClick={() => move(at - 1)}><ChevronLeft size={24} aria-hidden /></button>}
      <div className="story" role="progressbar" aria-label={tr("Dars")} aria-valuemin={1} aria-valuemax={all.length} aria-valuenow={at + 1}>{all.map((_, k) => <i key={k} className={k <= at ? "on" : ""} />)}</div>
      {at < last && <button className="link small" disabled={busy} onClick={() => void test()}>{preview ? tr("Yopish") : tr("Mashqqa o'tish")}</button>}</div></div>
    <Slide at={at * 10 + tab}>
      {at === 0 && kind !== "hook" && kind !== "end" && <span className="small mute">{tr(d.title)}</span>}
      {kind === "hook" && <><div className="tight"><span className="small mute">{d.level}, {tr("qisqa dars")}</span><h2>{tr(d.title)}</h2></div>
        <div className="talk"><Mascot size={92} /><p className="bubble">{pick(l.hook!.ask)}</p></div>
        <Choice key={at} options={l.hook!.options} answer={l.hook!.answer} why={pick(l.hook!.why)} onDone={mark} /></>}
      {kind === "forms" && <><h1>{tr("Formula")}</h1>
        {forms.length > 1 && (forms.every((g) => g.sign) ? <Seg label={tr("Formula")} value={String(tab)} options={forms.map((g, k) => [String(k), <><Sign s={g.sign} />{g.name}</>] as const)} onChange={(k) => setTab(Number(k))} />
          : <div className="chips wrap" style={{ flexWrap: "wrap" }} role="group" aria-label={tr("Formula")}>{forms.map((g, k) => <button key={k} className="chip" aria-pressed={k === tab} onClick={() => setTab(k)}>{g.name}</button>)}</div>)}
        <div className="stack">{forms[tab].forms.map((f) => <div key={f.ex} className="card stack"><Formula f={f} /><Line ex={f.ex} uz={f.tr} /></div>)}</div>
        <Legend forms={forms[tab].forms} /></>}
      {kind === "uses" && <><h1>{tr("Qachon ishlatiladi?")}</h1><div className="stack">{l.uses.map((u, k) => <div key={u.ex} className="card stack"><div className="row"><span className="place" aria-hidden>{k + 1}</span><h3>{pick(u)}</h3></div><Line ex={u.ex} uz={u.tr} /></div>)}</div></>}
      {kind === "video" && <><div className="tight"><h1>{tr("Video darslik")}</h1><p className="mute">{tr("Xohlasangiz ko'ring, xohlasangiz davom eting.")}</p></div><VideoCard v={d.video!} title={tr(d.title)} onOpen={() => { film.current = true; }} /></>}
      {kind === "slip" && <><div className="tight"><span className="small mute">{tr("Ko'p uchraydigan xato")}</span><h1>{tr("Qaysi biri to'g'ri?")}</h1></div><Choice key={at} options={slip} answer={l.slip!.right} why={pick(l.slip!.why)} onDone={mark} /></>}
      {kind === "build" && <><span className="small mute num">{tr("Gap tuzing, {n}/{total}", { n: n + 1, total: l.build.length })}</span><Build key={at} b={l.build[n]} onDone={mark} /></>}
      {kind === "repeat" && <><div className="tight"><h1>{tr("Tinglang va takrorlang")}</h1><p className="mute">{tr("Ovozingiz hech kimga yuborilmaydi.")}</p></div>
        <div className="stack">{l.uses.map((u) => <div key={u.ex} className="card stack"><p className="ex"><Rich s={u.ex} /></p><div className="row"><Say text={u.ex} /><Say slow text={u.ex} /><div className="grow"><Voice max={10} tight /></div></div></div>)}</div></>}
      {kind === "speak" && <><div className="tight"><span className="small mute">{tr("Endi o'zingiz gapiring")}</span><h1>{pick(l.speak!)}</h1></div>
        <div className="card stack"><Voice max={45} /></div>
        <details className="card"><summary><b>{tr("Namunani ko'rish")}</b></summary><div className="line" style={{ marginTop: 12 }}><p className="ex grow" lang="en">{l.speak!.sample}</p><Say text={l.speak!.sample} /></div></details></>}
      {kind === "end" && <>
        <section className="hero"><div className="row between"><div className="tight grow">{fresh && <span className="mute">{tr("Dars tugadi")}</span>}<h1>{fresh ? tr("Barakalla!") : tr(d.title)}</h1>
          {fresh && score.length > 0 && <p className="mute">{tr("{total} ta topshiriqdan {n} tasi birinchi urinishda to'g'ri.", { n: good, total: score.length })}</p>}</div><span className="pop"><Mascot size={92} happy={fresh} /></span></div>
          <button className="btn full" disabled={busy} onClick={() => void test()}>{preview ? tr("Yopish") : tr("Mashqni boshlash")}</button>
          {!preview && <p className="small mute">{tr("{n} savol, {m} daqiqa", { n: d.questions, m: d.minutes })}</p>}</section>
        {forms.length > 0 && <section className="card stack"><h2>{tr("Eslab qoling")}</h2><FormulaList forms={l.forms} /></section>}
        {d.rule && <div className="card"><Full text={d.rule} /></div>}
        <button className="btn plain full" onClick={again}><RotateCcw size={18} aria-hidden />{tr("Darsni qaytadan ko'rish")}</button></>}
    </Slide>
    {kind !== "end" && (kind !== "build" || open) && <button className="btn full float" disabled={!open} onClick={next}>{tr("Davom etish")}</button>}
  </>;
}
