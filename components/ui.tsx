"use client";
import { BookOpen, ChevronRight, Headphones, Mic, PenLine } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { DAYS, SKILL, SKILL_LIST, api, clock, copy, duration, openLink, wa } from "@/lib/client";
import type { Skill } from "@/lib/types";

export type View = { name: string; [k: string]: unknown };
interface Shell { go(v: View): void; back(): void; tab(name: string): void; toast(msg: string): void }
export const ShellContext = createContext<Shell>(null!);
export const useShell = () => useContext(ShellContext);

const ICON = { listening: Headphones, reading: BookOpen, writing: PenLine, speaking: Mic };
export function SkillTile({ skill }: { skill: Skill }) {
  const I = ICON[skill];
  return <span className="tile" style={{ background: `var(--${skill})` }} aria-hidden><I size={20} /></span>;
}

/** Ma'lumotni yuklaydi. Xato bo'lsa, qayta urinish tugmasini ko'rsatadi. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function useData<T = any>(action: string, input: object = {}) {
  const key = action + JSON.stringify(input);
  const [s, set] = useState<{ key: string; data?: T; error?: string }>({ key });
  const reload = useCallback(async () => {
    try { const data = await api<T>(action, JSON.parse(key.slice(action.length))); set({ key, data }); }
    catch (e) { set((o) => ({ key, data: o.key === key ? o.data : undefined, error: (e as Error).message })); }
  }, [action, key]);
  useEffect(() => { void reload(); }, [reload]);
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

export function Sheet({ title, onClose, children }: { title: string; onClose(): void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); }, []);
  return (
    <dialog ref={ref} className="sheet" onClose={onClose} onClick={(e) => e.target === ref.current && onClose()} aria-label={title}>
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

export function AskAi({ text, onClose }: { text: string; onClose(): void }) {
  const { toast } = useShell();
  const [body, setBody] = useState(`${text}\n\nShuni o'zbek tilida, sodda qilib tushuntirib bering.`);
  const open = async (url: string) => {
    const ok = await copy(body);
    toast(ok ? "Savol nusxalandi. Ochilgan oynaga qo'ying." : "Nusxalanmadi. Matnni qo'lda belgilab nusxalang.");
    if (ok) openLink(url);
  };
  return (
    <Sheet title="AI'dan so'rash" onClose={onClose}>
      <label className="field">Savolingiz<textarea rows={7} value={body} onChange={(e) => setBody(e.target.value)} /></label>
      <p className="small mute">Savol nusxalanadi va AI oynasi ochiladi. Matnni o&apos;sha yerga qo&apos;yib yuboring, keyin Telegram&apos;ga qayting. Ishingiz saqlanib turadi.</p>
      <button className="btn full" onClick={() => open("https://chatgpt.com/")}>ChatGPT&apos;da ochish</button>
      <button className="btn soft full" onClick={() => open("https://gemini.google.com/app")}>Gemini&apos;da ochish</button>
    </Sheet>
  );
}

export const Item = ({ skill, title, sub, right, onClick }: { skill?: Skill; title: string; sub?: ReactNode; right?: ReactNode; onClick?(): void }) => {
  const inner = <>{skill && <SkillTile skill={skill} />}<span className="tight grow"><h3>{title}</h3>{sub && <span className="small mute">{sub}</span>}</span>{right}{onClick && <ChevronRight size={18} color="var(--mute)" aria-hidden style={{ flex: "none" }} />}</>;
  return onClick ? <button className="item" onClick={onClick}>{inner}</button> : <div className="item">{inner}</div>;
};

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
        <div><h2>Skill bo&apos;yicha natija</h2><p className="small mute">Oxirgi 3 ta ishning o&apos;rtacha bandi{target ? `. Maqsad: ${target.toFixed(1)}` : ""}</p></div>
        {SKILL_LIST.map((k) => {
          const r = s.skills.find((x: { skill: string }) => x.skill === k);
          const diff = r?.before != null ? r.band - r.before : null;
          return <div key={k} className="tight" style={{ gap: 6 }}>
            <div className="row between"><h3>{SKILL[k]}</h3><span className="num">{r ? <b>{r.band.toFixed(1)}</b> : <span className="small mute">hali natija yo&apos;q</span>}</span></div>
            <div className="meter"><i style={{ width: `${r ? (r.band / 9) * 100 : 0}%`, background: `var(--${k})` }} /></div>
            {r && <span className="small mute">{r.done} ta ish{r.total ? `, ${Math.round((r.correct / r.total) * 100)}% to'g'ri` : ""}{diff !== null && Math.abs(diff) >= 0.1 ? `, avvalgidan ${Math.abs(diff).toFixed(1)} ${diff > 0 ? "yuqori" : "past"}` : ""}</span>}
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

export const buzz = (t: "success" | "error") => { try { wa()?.HapticFeedback.notificationOccurred(t); } catch { /* eski Telegram */ } };
