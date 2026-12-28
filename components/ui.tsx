"use client";
import { BookOpen, Check, ChevronRight, EllipsisVertical, Eye, Headphones, Mic, PenLine, TriangleAlert, type LucideIcon } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { DAYS, SKILL, SKILL_LIST, api, clock, copy, duration, openLink, wa } from "@/lib/client";
import { LEVELS, type Cefr } from "@/lib/levels";
import type { Integrity, Skill } from "@/lib/types";

export type View = { name: string; [k: string]: unknown };
interface Shell {
  go(v: View): void; back(): void; tab(name: string): void; toast(msg: string): void;
  /** Telegram'ning Orqaga tugmasi sahifadan chiqarmay, avval shu amalni bajaradi. Bekor qiluvchi funksiya qaytadi. */
  hold(f: () => void): () => void;
}
export const ShellContext = createContext<Shell>(null!);
export const useShell = () => useContext(ShellContext);

/** Qisqa xabar. Ochiq oyna sahifani to'sib turadi, shuning uchun xabar oynaning ichida ham chiqadi. */
export const ToastContext = createContext("");
export function Toast() {
  const msg = useContext(ToastContext);
  return <div role="status">{msg && <div className="toast">{msg}</div>}</div>;
}

const kept = new Map<string, unknown>();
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

const ICON = { listening: Headphones, reading: BookOpen, writing: PenLine, speaking: Mic };
export function SkillTile({ skill }: { skill: Skill }) {
  const I = ICON[skill];
  return <span className="tile" style={{ background: `var(--${skill})` }} aria-hidden><I size={20} /></span>;
}

/** Ma'lumotni yuklaydi. Xato bo'lsa, qayta urinish tugmasini ko'rsatadi. `first`: allaqachon yuklangan ma'lumot. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function useData<T = any>(action: string, input: object = {}, first?: unknown) {
  const key = action + JSON.stringify(input);
  const [s, set] = useState<{ key: string; data?: T; error?: string }>({ key, data: first as T | undefined });
  const ready = useRef(first !== undefined);
  const reload = useCallback(async () => {
    try { const data = await api<T>(action, JSON.parse(key.slice(action.length))); set({ key, data }); }
    catch (e) { set((o) => ({ key, data: o.key === key ? o.data : undefined, error: (e as Error).message })); }
  }, [action, key]);
  useEffect(() => { if (ready.current) ready.current = false; else void reload(); }, [reload]);
  const cur = s.key === key ? s : { key };
  const fallback = cur.data !== undefined ? null : "error" in cur && cur.error
    ? <div className="card stack" role="alert"><p>{cur.error}</p><button className="btn soft" onClick={() => { set({ key }); void reload(); }}>Qayta urinish</button></div>
    : <div className="stack" aria-label="Yuklanmoqda" aria-busy><div className="skel" /><div className="skel" /><div className="skel" /></div>;
  return { data: (cur as { data?: T }).data, fallback, reload };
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

/** Pastdan chiqadigan oyna. `locked`: ichida yozilgan narsa bor, tashqariga bosilganda yopilmaydi. */
export function Sheet({ title, onClose, locked, children }: { title: string; onClose(): void; locked?: boolean; children: ReactNode }) {
  const { hold } = useShell();
  const ref = useRef<HTMLDialogElement>(null), close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); return hold(() => close.current()); }, [hold]);
  // Oynaning chetiga tegib ketish hisobga olinmaydi, faqat undan tashqariga bosish
  const outside = (e: React.MouseEvent) => { const r = ref.current!.getBoundingClientRect(); return e.clientY < r.top || e.clientX < r.left || e.clientX > r.right; };
  return (
    <dialog ref={ref} className="sheet" onClose={onClose} onClick={(e) => { if (e.target === ref.current && !locked && outside(e)) onClose(); }} aria-label={title}>
      <Toast />
      <div className="stack" style={{ gap: 16 }}>
        <div className="row between"><h2>{title}</h2><button className="link" onClick={onClose}>Yopish</button></div>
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
  return ask ? <Confirm title="Saqlamasdan chiqasizmi?" text="Yozganlaringiz yo'qoladi." action="Saqlamay chiqish" onClose={() => setAsk(false)} onYes={async () => back()} /> : null;
}

/** Vazifa izohi: bir nechta qator bo'lsa, tartib raqamli ro'yxat */
export const steps = (note: string) => note.split("\n").map((l) => l.trim()).filter(Boolean);
export function Steps({ note, bare }: { note: string; bare?: boolean }) {
  const l = steps(note);
  return l.length > 1 ? <div className="tight">{!bare && <h3>Bu vazifada {l.length} ta ish bor</h3>}<ol style={{ margin: 0, paddingLeft: 24 }}>{l.map((x, i) => <li key={i} className="pre">{x}</li>)}</ol></div> : <p className="pre">{note}</p>;
}

export function LevelChips({ value, onChange }: { value?: Cefr; onChange(l: Cefr): void }) {
  return <div className="chips" role="group" aria-label="Daraja">{LEVELS.map((l) => <button key={l} className="chip" aria-pressed={value === l} onClick={() => onChange(l)}>{l}</button>)}</div>;
}

/** Kalitsiz, bepul yo'l: savol nusxalanadi, o'qituvchi uni ChatGPT saytiga o'zi qo'yadi */
export function FreeAi({ action, id }: { action: "attemptPrompt" | "studentPrompt"; id: string | number }) {
  const { toast } = useShell();
  const [busy, run] = useRun();
  const [text, setText] = useState<string>();
  return <>
    <button className="btn plain full" disabled={busy} onClick={() => run(async () => setText((await api<{ text: string }>(action, { id })).text))}>Bepul ChatGPT&apos;da tekshirish</button>
    {text && <Sheet title="Bepul tekshirish" onClose={() => setText(undefined)}>
      <ol style={{ margin: 0, paddingLeft: 22 }} className="stack"><li>Pastdagi tugma matnni nusxalaydi va ChatGPT&apos;ni ochadi.</li><li>Matnni o&apos;sha yerga qo&apos;yib, yuboring.</li><li>Javobni o&apos;qib, Telegram&apos;ga qayting.</li></ol>
      <textarea aria-label="Nusxalanadigan matn" rows={6} readOnly value={text} onFocus={(e) => e.target.select()} />
      <p className="small mute">O&apos;quvchining ismi qo&apos;shilmagan, lekin matn ichida shaxsiy ma&apos;lumot yo&apos;qligini tekshiring.</p>
      <button className="btn full" onClick={async () => { const ok = await copy(text); toast(ok ? "Nusxalandi. ChatGPT'ga qo'ying." : "Nusxalanmadi. Matnni belgilab, qo'lda nusxalang."); if (ok) openLink("https://chatgpt.com/"); }}>Nusxalash va ChatGPT&apos;ni ochish</button>
    </Sheet>}
  </>;
}

export function IntegrityTag({ i }: { i?: Integrity | null }) {
  if (!i) return null;
  return i.level === "risk" ? <span className="tag bad"><TriangleAlert size={14} aria-hidden />Shubhali</span>
    : i.level === "check" ? <span className="tag warn"><Eye size={14} aria-hidden />Tekshiring</span> : <span className="tag good"><Check size={14} aria-hidden />Shubha yo&apos;q</span>;
}

interface ItemProps { skill?: Skill; title: string; sub?: ReactNode; right?: ReactNode; onClick?(): void }
const itemBody = ({ skill, title, sub, right }: ItemProps) => <>{skill && <SkillTile skill={skill} />}<span className="tight grow"><h3>{title}</h3>{sub && <span className="small mute">{sub}</span>}</span>{right}</>;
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
    <button className="icon-btn" aria-haspopup="dialog" aria-label={`${p.title}: amallar`} onClick={onMenu}><EllipsisVertical size={20} aria-hidden /></button></div>;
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
  if (a.status === "submitted") return <span className="tag warn">Tekshirilmoqda</span>;
  if (a.status !== "graded") return null;
  return <span className="tag num">{a.total != null ? `${a.correct}/${a.total}` : `Band ${a.band?.toFixed(1)}`}</span>;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function Stats({ s, target, onOpen }: { s: any; target?: number | null; onOpen(id: number): void }) {
  const [day, setDay] = useState(6);
  const max = Math.max(...s.days.map((d: { seconds: number }) => d.seconds), 600);
  const label = (d: string) => DAYS[new Date(`${d}T12:00:00`).getDay()];
  return (
    <>
      <div className="figures">
        <div><b className="num">{s.done}</b><span>ishlangan test</span></div>
        <div><b className="num">{s.correct}</b><span>to&apos;g&apos;ri javob</span></div>
        <div><b className="num">{s.wrong}</b><span>xato javob</span></div>
      </div>
      <section className="card stack">
        <div className="row between wrap"><h2>Dars vaqti</h2><span className="small mute">Jami: {duration(s.seconds)}</span></div>
        <div className="bars" role="group" aria-label="Oxirgi 7 kundagi dars vaqti">
          {s.days.map((d: { day: string; seconds: number }, i: number) => (
            <button key={d.day} aria-pressed={i === day} aria-label={`${label(d.day)}: ${duration(d.seconds)}`} onClick={() => setDay(i)} onMouseEnter={() => setDay(i)}>
              <span className="plot"><i style={{ height: d.seconds ? `${Math.max(4, (d.seconds / max) * 100)}%` : 0 }} /></span>{label(d.day)}
            </button>))}
        </div>
        <p className="small">{day === 6 ? "Bugun" : label(s.days[day].day)}: <b>{duration(s.days[day].seconds)}</b></p>
      </section>
      <section className="card stack" style={{ gap: 18 }}>
        <div><h2>Skill bo&apos;yicha natija</h2><p className="small mute">Oxirgi 3 ta ishning o&apos;rtachasi: Listening va Reading foizda, Writing va Speaking bandda{target ? `. Maqsad: ${target.toFixed(1)}` : ""}</p></div>
        {SKILL_LIST.map((k) => {
          const r = s.skills.find((x: { skill: string }) => x.skill === k);
          const pct = k === "listening" || k === "reading", show = (n: number) => pct ? `${Math.round(n)}%` : n.toFixed(1);
          const diff = r?.before != null && r.value != null ? r.value - r.before : null;
          return <div key={k} className="tight" style={{ gap: 6 }}>
            <div className="row between"><h3>{SKILL[k]}</h3><span className="num">{r?.value != null ? <b>{show(r.value)}</b> : <span className="small mute">hali natija yo&apos;q</span>}</span></div>
            <div className="meter"><i style={{ width: `${r?.value != null ? (pct ? r.value : (r.value / 9) * 100) : 0}%`, background: `var(--${k})` }} /></div>
            {r && <span className="small mute">{r.done} ta ish{diff !== null && Math.abs(diff) >= (pct ? 1 : 0.1) ? `, avvalgidan ${show(Math.abs(diff))} ${diff > 0 ? "yuqori" : "past"}` : ""}</span>}
          </div>;
        })}
      </section>
      <section className="stack"><h2>Oxirgi ishlar</h2>
        {s.recent.length ? <div className="list">{s.recent.map((a: { id: number; title: string; skill: Skill; seconds: number; submitted_at: string; status: string }) =>
          <Item key={a.id} skill={a.skill} title={a.title} sub={`${clock(a.seconds)} sarflandi`} right={<Score a={a} />} onClick={() => onOpen(a.id)} />)}</div>
          : <p className="card mute">Hali topshirilgan ish yo&apos;q.</p>}
      </section>
    </>
  );
}

export const buzz = (t: "success" | "error" | "hold") => { try { const h = wa()?.HapticFeedback; if (t === "hold") h?.impactOccurred("medium"); else h?.notificationOccurred(t); } catch { /* eski Telegram */ } };
