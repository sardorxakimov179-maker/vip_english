"use client";
import { Blocks, BookA, BookOpen, Check, ChevronRight, EllipsisVertical, Eye, Headphones, Mic, PenLine, TriangleAlert, type LucideIcon } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { SKILL, SKILL_LIST, api, buzz, cache, changes, clock, copy, duration, openLink, tr, wa, weekday } from "@/lib/client";
import { LEVELS, type Cefr } from "@/lib/levels";
import { isLesson } from "@/lib/lesson";
import { isAuto, type Integrity, type Skill } from "@/lib/types";
import { Count, Meter, levelColor } from "./fx";

export type View = { name: string; [k: string]: unknown };
interface Shell {
  go(v: View): void; back(): void; tab(name: string): void; toast(msg: string): void;
  /** O'quvchining darajasi o'zgardi: butun ekranda animatsiya chiqadi */
  levelUp(to: Cefr, from?: Cefr): void;
  /** Telegram'ning Orqaga tugmasi sahifadan chiqarmay, avval shu amalni bajaradi. Bekor qiluvchi funksiya qaytadi. */
  hold(f: () => void): () => void;
}
export const ShellContext = createContext<Shell>(null!);
export const useShell = () => useContext(ShellContext);

/** Qisqa xabar. Ochiq oyna sahifani to'sib turadi, shuning uchun xabar oynaning ichida ham chiqadi. */
export const ToastContext = createContext("");
export function Toast() {
  const msg = useContext(ToastContext);
  return <div role="status">{msg && <div className="toast" key={msg}>{msg}</div>}</div>;
}

const kept = new Map<string, unknown>();
export const setKept = (key: string, x: unknown) => kept.set(key, x);
/** Boshqa ekranga o'tib qaytilganda tanlov (daraja, bo'lim) joyida turadi */
export function useKept<T>(key: string, init: T) {
  const [v, set] = useState<T>(() => (kept.has(key) ? kept.get(key) as T : init));
  return [v, (x: T) => { kept.set(key, x); set(x); }] as const;
}

/** Ilovaga qaytilganda ma'lumotni yangilaydi: yangi vazifa yoki topshirilgan ish darhol ko'rinadi */
export function useRefresh(reload: () => unknown) {
  useEffect(() => {
    let at = Date.now();
    const f = () => { if (document.visibilityState === "visible" && Date.now() - at > 3000) { at = Date.now(); void reload(); } };
    const w = wa()?.initData ? wa() : undefined;
    document.addEventListener("visibilitychange", f); w?.onEvent("activated", f);
    return () => { document.removeEventListener("visibilitychange", f); w?.offEvent("activated", f); };
  }, [reload]);
}

const ICON: Record<Skill, LucideIcon> = { grammar: Blocks, vocabulary: BookA, listening: Headphones, reading: BookOpen, writing: PenLine, speaking: Mic };
export function SkillTile({ skill }: { skill: Skill }) {
  const I = ICON[skill];
  return <span className="tile" style={{ background: `var(--${skill})` }} aria-hidden><I size={20} /></span>;
}

/** Ma'lumotni yuklaydi. Xato bo'lsa, qayta urinish tugmasini ko'rsatadi. `keep`: ro'yxat ekrani, avval oxirgi yuklangani chiqadi, yangisi orqa fonda keladi. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function useData<T = any>(action: string, input: object = {}, keep = false) {
  const key = action + JSON.stringify(input), last = useRef(key), asked = useRef(0), shown = useRef(0);
  const kept = () => (keep ? cache.get(key) as { at: number; data: T } | undefined : undefined);
  const [s, set] = useState<{ key: string; data?: T; error?: string }>(() => ({ key, data: kept()?.data }));
  const reload = useCallback(async () => {
    // Kechikib kelgan eski javob yangisining o'rnini egallamaydi: tanlov tez almashtirilganda yoki ro'yxat ketma-ket yangilanganda
    const n = ++asked.current, was = changes();
    const put = (f: (o?: T) => { data?: T; error?: string }) => { if (last.current === key && n > shown.current) { shown.current = n; set((o) => ({ key, ...f(o.key === key ? o.data : undefined) })); } };
    try { const data = await api<T>(action, JSON.parse(key.slice(action.length))); if (keep && was === changes()) cache.set(key, { at: Date.now(), data }); put(() => ({ data })); }
    catch (e) { put((data) => ({ data, error: (e as Error).message })); }
  }, [action, key, keep]);
  useEffect(() => {
    last.current = key;
    const c = kept();
    if (c) set((o) => (o.key === key && o.data === c.data ? o : { key, data: c.data }));
    if (!c || Date.now() - c.at > 1500) void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reload]);
  const cur: { data?: T; error?: string } = s.key === key ? s : { data: kept()?.data };
  const fallback = cur.data !== undefined ? null : cur.error
    ? <div className="card stack" role="alert"><p>{cur.error}</p><button className="btn soft" onClick={() => { set({ key }); void reload(); }}>{tr("Qayta urinish")}</button></div>
    : <div className="stack" aria-label={tr("Yuklanmoqda")} aria-busy><div className="skel" /><div className="skel" /><div className="skel" /></div>;
  return { data: cur.data, error: cur.error, fallback, reload };
}

/** Tugma bosilganda ishlaydigan amal: ikki marta bosilishdan himoya va xato xabari bilan. */
export function useRun() {
  const { toast } = useShell();
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const run = async (fn: () => Promise<unknown>) => {
    if (lock.current) return;
    lock.current = true; setBusy(true);
    try { await fn(); } catch (e) { toast((e as Error).message); } finally { lock.current = false; setBusy(false); }
  };
  return [busy, run] as const;
}

/** Testni ochadi. Grammatikada oldin qisqa dars chiqadi, boshlangan ish esa qolgan joyidan davom etadi. */
export function useOpen() {
  const { go } = useShell(), [busy, run] = useRun();
  return [busy, (t: { id: string; lesson?: boolean; status?: string | null }, assignment?: number) => {
    if ((isLesson(t.id) || t.lesson) && t.status !== "in_progress") return go({ name: "lesson", id: t.id, assignment });
    void run(async () => go({ name: "attempt", id: (await api("start", { testId: t.id, assignmentId: assignment })).id }));
  }] as const;
}

/** Pastdan chiqadigan oyna. `locked`: ichida yozilgan narsa bor, tashqariga bosilganda yopilmaydi. */
export function Sheet({ title, onClose, locked, children }: { title: string; onClose(): void; locked?: boolean; children: ReactNode }) {
  const { hold } = useShell();
  const ref = useRef<HTMLDialogElement>(null), close = useRef(onClose), born = useRef(0);
  useEffect(() => { close.current = onClose; });
  useEffect(() => { const d = ref.current; if (d && !d.open) { d.showModal(); born.current = Date.now(); } return hold(() => close.current()); }, [hold]);
  // Faqat oynadan tashqariga bosish hisoblanadi: chetiga tegib ketish ham, tugma ikki marta bosilib, ikkinchisi chiqib kelayotgan oynaga tushgani ham emas
  const outside = (e: React.MouseEvent) => { const r = ref.current!.getBoundingClientRect(); return Date.now() - born.current > 400 && (e.clientY < r.top || e.clientX < r.left || e.clientX > r.right); };
  return (
    <dialog ref={ref} className="sheet" onClose={onClose} onCancel={(e) => { if (locked && e.target === ref.current) { e.preventDefault(); onClose(); } }} onClick={(e) => { if (e.target === ref.current && !locked && outside(e)) onClose(); }} aria-label={title}>
      <Toast />
      <div className="stack" style={{ gap: 16 }}>
        <div className="row between"><h2>{title}</h2><button className="link" onClick={onClose}>{tr("Yopish")}</button></div>
        {children}
      </div>
    </dialog>
  );
}

export function Confirm({ title, text, action, safe, onYes, onClose }: { safe?: boolean; title: string; text: string; action: string; onYes(): Promise<unknown>; onClose(): void }) {
  const [busy, run] = useRun();
  return <Sheet title={title} onClose={onClose}><p>{text}</p>
    <button className={`btn full${safe ? "" : " danger"}`} disabled={busy} onClick={() => run(async () => { await onYes(); onClose(); })}>{action}</button></Sheet>;
}

/** Saqlanmagan o'zgarish bor paytda Orqaga bosilsa yoki ilova yopilsa, avval so'raladi */
export function Unsaved({ when }: { when: boolean }) {
  const { hold, back } = useShell();
  const [ask, setAsk] = useState(false);
  useEffect(() => {
    if (!when) return;
    const w = wa()?.initData ? wa() : undefined, off = hold(() => setAsk(true));
    w?.enableClosingConfirmation();
    return () => { off(); w?.disableClosingConfirmation(); };
  }, [when, hold]);
  return ask ? <Confirm title={tr("Saqlamasdan chiqasizmi?")} text={tr("Yozganlaringiz yo'qoladi.")} action={tr("Saqlamay chiqish")} onClose={() => setAsk(false)} onYes={async () => back()} /> : null;
}

/** Vazifa izohi: bir nechta qator bo'lsa, tartib raqamli ro'yxat */
export const steps = (note: string) => note.split("\n").map((l) => l.trim()).filter(Boolean);
export function Steps({ note, bare }: { note: string; bare?: boolean }) {
  const l = steps(note);
  return l.length > 1 ? <div className="tight">{!bare && <h3>{tr("Bu vazifada {n} ta ish bor", { n: l.length })}</h3>}<ol style={{ margin: 0, paddingLeft: 24 }}>{l.map((x, i) => <li key={i} className="pre">{x}</li>)}</ol></div> : <p className="pre">{note}</p>;
}

/** Yonma-yon tugmalar: tanlangani ostidagi belgi sirg'anib yuradi */
export function Seg<T extends string | boolean>({ label, value, options, onChange, className = "", style }: { label: string; value?: T; options: readonly (readonly [T, ReactNode])[]; onChange(v: T, e: React.MouseEvent): void; className?: string; style?: CSSProperties }) {
  const i = options.findIndex(([k]) => k === value);
  return <div className={`seg ${className}`} role="group" aria-label={label} style={{ "--n": options.length, "--i": Math.max(0, i), ...style } as CSSProperties}>{i >= 0 && <i aria-hidden />}{options.map(([k, l]) =>
    <button type="button" key={String(k)} aria-pressed={k === value} onClick={(e) => { if (k !== value) { buzz("tick"); onChange(k, e); } }}>{l}</button>)}</div>;
}
export const LevelChips = ({ value, onChange }: { value?: Cefr; onChange(l: Cefr): void }) =>
  <Seg className="levels" label={tr("Daraja")} value={value} options={LEVELS.map((l) => [l, l] as const)} onChange={onChange} style={value && levelColor(value)} />;

/** `at` almashganda ichidagilar o'ngdan yoki chapdan kirib keladi: masalan, A1 dan A2 ga o'tganda */
export function Slide({ at, children }: { at: number; children: ReactNode }) {
  const [s, set] = useState({ at, dx: 0 });
  if (s.at !== at) set({ at, dx: at > s.at ? 36 : -36 });
  return <div key={at} className="slide" style={s.dx ? { "--dx": `${s.dx}px` } as CSSProperties : undefined}>{children}</div>;
}

/** Kalitsiz, bepul yo'l: savol nusxalanadi, o'qituvchi uni ChatGPT saytiga o'zi qo'yadi */
export function FreeAi({ action, id }: { action: "attemptPrompt" | "studentPrompt"; id: string | number }) {
  const { toast } = useShell();
  const [busy, run] = useRun();
  const [text, setText] = useState<string>();
  return <>
    <button className="btn plain full" disabled={busy} onClick={() => run(async () => setText((await api<{ text: string }>(action, { id })).text))}>{tr("Bepul ChatGPT'da tekshirish")}</button>
    {text && <Sheet title={tr("Bepul tekshirish")} onClose={() => setText(undefined)}>
      <ol style={{ margin: 0, paddingLeft: 22 }} className="stack"><li>{tr("Pastdagi tugma matnni nusxalaydi va ChatGPT'ni ochadi.")}</li><li>{tr("Matnni o'sha yerga qo'yib, yuboring.")}</li><li>{tr("Javobni o'qib, Telegram'ga qayting.")}</li></ol>
      <textarea aria-label={tr("Nusxalanadigan matn")} rows={6} readOnly value={text} onFocus={(e) => e.target.select()} />
      <p className="small mute">{tr("O'quvchining ismi qo'shilmagan, lekin matn ichida shaxsiy ma'lumot yo'qligini tekshiring.")}</p>
      <button className="btn full" onClick={async () => { const ok = await copy(text); toast(ok ? tr("Nusxalandi. ChatGPT'ga qo'ying.") : tr("Nusxalanmadi. Matnni belgilab, qo'lda nusxalang.")); if (ok) openLink("https://chatgpt.com/"); }}>{tr("Nusxalash va ChatGPT'ni ochish")}</button>
    </Sheet>}
  </>;
}

export function IntegrityTag({ i }: { i?: Integrity | null }) {
  if (!i) return null;
  return i.level === "risk" ? <span className="tag bad"><TriangleAlert size={14} aria-hidden />{tr("Shubhali")}</span>
    : i.level === "check" ? <span className="tag warn"><Eye size={14} aria-hidden />{tr("Tekshiring")}</span> : <span className="tag good"><Check size={14} aria-hidden />{tr("Shubha yo'q")}</span>;
}

interface ItemProps { skill?: Skill; lead?: ReactNode; title: string; sub?: ReactNode; right?: ReactNode; onClick?(): void }
// Tayyor test va unit nomi o'zbekcha keladi, inglizchasi lug'atda. Boshqa matnlar o'zicha qoladi.
const itemBody = ({ skill, lead, title, sub, right }: ItemProps) => <>{lead ?? (skill && <SkillTile skill={skill} />)}<span className="tight grow"><h3>{tr(title)}</h3>{sub && <span className="small mute">{sub}</span>}</span>{right}</>;
export const Item = (p: ItemProps) => {
  const inner = <>{itemBody(p)}{p.onClick && <ChevronRight size={18} color="var(--mute)" aria-hidden style={{ flex: "none" }} />}</>;
  return p.onClick ? <button className="item" onClick={p.onClick}>{inner}</button> : <div className="item">{inner}</div>;
};

/** Bosib turilsa, sichqonchaning o'ng tugmasi yoki uch nuqta bosilsa, menyu ochiladigan qator */
export function HoldItem({ onMenu, ...p }: ItemProps & { onMenu(): void }) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined), held = useRef(false), at = useRef([0, 0]);
  const stop = () => clearTimeout(timer.current);
  const open = () => { stop(); if (held.current) return; held.current = true; buzz("hold"); onMenu(); };
  useEffect(() => () => clearTimeout(timer.current), []);
  return <div className="item more">
    <button className="item" onClick={() => { if (!held.current) p.onClick?.(); }} onContextMenu={(e) => { e.preventDefault(); open(); }}
      onPointerDown={(e) => { stop(); held.current = false; at.current = [e.clientX, e.clientY]; if (!e.button) timer.current = setTimeout(open, 450); }}
      onPointerMove={(e) => { if (Math.hypot(e.clientX - at.current[0], e.clientY - at.current[1]) > 10) stop(); }}
      onPointerUp={stop} onPointerCancel={stop} onPointerLeave={stop}
      // Barmoq ko'tarilganda telefon yana bitta "bosish" yuboradi. U endi ochilgan menyuning ustiga tushib qolmasin.
      onTouchEnd={(e) => { if (held.current && e.cancelable) e.preventDefault(); }}>{itemBody(p)}</button>
    <button className="icon-btn" aria-haspopup="dialog" aria-label={tr("{title}: amallar", { title: tr(p.title) })} onClick={onMenu}><EllipsisVertical size={20} aria-hidden /></button></div>;
}

export interface Act { icon: LucideIcon; label: string; sub?: string; danger?: boolean; run(): unknown }
/** Amallar menyusi. `run` false qaytarsa, oyna yopilmaydi. */
export function Menu({ title, acts, onClose }: { title: string; acts: Act[]; onClose(): void }) {
  const [busy, run] = useRun();
  return <Sheet title={title} onClose={onClose}><div className="list">{acts.map(({ icon: I, label, sub, danger, ...a }) =>
    <button key={label} className={`item${danger ? " danger" : ""}`} disabled={busy} onClick={() => run(async () => { if (await a.run() !== false) onClose(); })}>
      <I size={20} aria-hidden style={{ flex: "none" }} /><span className="tight grow"><h3>{label}</h3>{sub && <span className="small mute">{sub}</span>}</span></button>)}</div></Sheet>;
}

export function Score({ a }: { a: { status?: string | null; band?: number | null; correct?: number | null; total?: number | null } }) {
  if (a.status === "submitted") return <span className="tag warn">{tr("Tekshirilmoqda")}</span>;
  if (a.status !== "graded") return null;
  return <span className="tag num">{a.total != null ? `${a.correct}/${a.total}` : `Band ${a.band?.toFixed(1)}`}</span>;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function Stats({ s, target, onOpen }: { s: any; target?: number | null; onOpen(id: number): void }) {
  const [day, setDay] = useState(6);
  const max = Math.max(...s.days.map((d: { seconds: number }) => d.seconds), 600);
  return (
    <>
      <div className="figures">
        <div><b className="num"><Count to={s.done} /></b><span>{tr("ishlangan test")}</span></div>
        <div><b className="num"><Count to={s.correct} /></b><span>{tr("to'g'ri javob")}</span></div>
        <div><b className="num"><Count to={s.wrong} /></b><span>{tr("xato javob")}</span></div>
      </div>
      <section className="card stack">
        <div className="row between wrap"><h2>{tr("Dars vaqti")}</h2><span className="small mute">{tr("Jami: {time}", { time: duration(s.seconds) })}</span></div>
        <div className="bars" role="group" aria-label={tr("Oxirgi 7 kundagi dars vaqti")}>
          {s.days.map((d: { day: string; seconds: number }, i: number) => (
            <button key={d.day} aria-pressed={i === day} aria-label={`${weekday(d.day)}: ${duration(d.seconds)}`} onClick={() => setDay(i)} onMouseEnter={() => setDay(i)}>
              <span className="plot"><i style={{ height: d.seconds ? `${Math.max(4, (d.seconds / max) * 100)}%` : 0, animationDelay: `${i * .05}s` }} /></span>{weekday(d.day)}
            </button>))}
        </div>
        <p className="small">{day === 6 ? tr("Bugun") : weekday(s.days[day].day)}: <b>{duration(s.days[day].seconds)}</b></p>
      </section>
      <section className="card stack" style={{ gap: 18 }}>
        <div><h2>{tr("Skill bo'yicha natija")}</h2><p className="small mute">{tr("Oxirgi 3 ta ishning o'rtachasi: Writing va Speaking bandda, qolganlari foizda.")}{target ? ` ${tr("Maqsad: {band}.", { band: target.toFixed(1) })}` : ""}</p></div>
        {SKILL_LIST.map((k) => {
          const r = s.skills.find((x: { skill: string }) => x.skill === k);
          const pct = isAuto(k), show = (n: number) => pct ? `${Math.round(n)}%` : n.toFixed(1);
          const diff = r?.before != null && r.value != null ? r.value - r.before : null;
          return <div key={k} className="tight" style={{ gap: 6 }}>
            <div className="row between"><h3>{SKILL[k]}</h3><span className="num">{r?.value != null ? <b>{show(r.value)}</b> : <span className="small mute">{tr("hali natija yo'q")}</span>}</span></div>
            <Meter value={r?.value != null ? (pct ? r.value : (r.value / 9) * 100) : 0} color={`var(--${k})`} />
            {r && <span className="small mute">{tr("{n} ta ish", { n: r.done })}{diff !== null && Math.abs(diff) >= (pct ? 1 : 0.1) ? `, ${tr(diff > 0 ? "avvalgidan {x} yuqori" : "avvalgidan {x} past", { x: show(Math.abs(diff)) })}` : ""}</span>}
          </div>;
        })}
      </section>
      <section className="stack"><h2>{tr("Oxirgi ishlar")}</h2>
        {s.recent.length ? <div className="list">{s.recent.map((a: { id: number; title: string; skill: Skill; seconds: number; submitted_at: string; status: string }) =>
          <Item key={a.id} skill={a.skill} title={a.title} sub={tr("{time} sarflandi", { time: clock(a.seconds) })} right={<Score a={a} />} onClick={() => onOpen(a.id)} />)}</div>
          : <p className="card mute">{tr("Hali topshirilgan ish yo'q.")}</p>}
      </section>
    </>
  );
}
