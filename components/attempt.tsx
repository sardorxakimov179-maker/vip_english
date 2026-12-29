"use client";
import { Check, Mic, Square, X } from "lucide-react";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { SKILL, api, buzz, clock, duration, media, remember, tr, upload, wa, when } from "@/lib/client";
import { louder, meter } from "@/lib/audio";
import { EXAM_PASS, PASS, courseId, isFinal } from "@/lib/course-id";
import { wordCount } from "@/lib/grade";
import { key } from "@/lib/i18n";
import type { Cefr } from "@/lib/levels";
import { isAuto as auto, type AiReview, type Integrity, type Mark, type Question, type Role, type Skill, type TableData, type TestContent } from "@/lib/types";
import { AskChat } from "./chat";
import { Count, Meter, Ring, confetti, sparks } from "./fx";
import { noteLevel } from "./student";
import { Confirm, FreeAi, IntegrityTag, Unsaved, useData, useRun, useShell } from "./ui";

interface A {
  id: number; user_id: string; test_id: string; assignment_id: number | null; status: "in_progress" | "submitted" | "graded"; content: TestContent;
  answers: Record<string, string>; correct: number | null; total: number | null; marks: Mark[] | null; ai_review: AiReview | null;
  band: number | null; comment: string | null; seconds: number; submitted_at: string; title: string; skill: Skill; level: string; minutes: number;
  student: string; late: boolean; integrity?: Integrity | null; recordings: number[]; ai?: boolean;
  /** Mashqda darhol tekshirilgan javoblar */
  checked: Record<string, boolean>;
  /** O'qituvchi qo'ygan baho maqsadga yetgan yoki eng yaxshi natija */
  praise?: "target" | "best" | null;
}

export function Attempt({ id, role }: { id: number; role: Role }) {
  const { data, fallback, reload } = useData<A>("attempt", { id });
  const [sent, setSent] = useState(false);
  if (!data) return fallback;
  return data.status === "in_progress" && role === "student" ? <Runner a={data} onSent={() => setSent(true)} onDone={reload} /> : <Result a={data} role={role} reload={reload} sent={sent} />;
}

/* ---------- umumiy qismlar ---------- */

function DataTable({ t }: { t: TableData }) {
  return <div className="card scroll"><table><caption>{t.caption}</caption><thead><tr>{t.head.map((h, i) => <th key={i} scope="col">{h}</th>)}</tr></thead>
    <tbody>{t.rows.map((r) => <tr key={r[0]}>{r.map((c, i) => i ? <td key={i}>{c}</td> : <th key={i} scope="row">{c}</th>)}</tr>)}</tbody></table></div>;
}

function useMedia(url: string) {
  const [src, setSrc] = useState<string>();
  const [error, setError] = useState("");
  useEffect(() => {
    if (url.startsWith("/audio/")) { setSrc(url); return; }
    let made = "", off = false;
    media(url).then((b) => (url.startsWith("/api/recording") ? louder(b) : b)).then((b) => { const u = URL.createObjectURL(b); made = u; if (off) URL.revokeObjectURL(u); else setSrc(u); }).catch((e) => setError(e.message));
    return () => { off = true; if (made) URL.revokeObjectURL(made); };
  }, [url]);
  return { src, error, setError };
}
interface PlayerProps { url: string; label: string; sticky?: boolean; onPlaying?(v: boolean): void }
/** Audio ochilmasa yoki internet uzilsa, sababi va qayta urinish tugmasi chiqadi, eshitish to'xtagan joydan davom etadi */
export function Player(p: PlayerProps) {
  const [n, setN] = useState(0), at = useRef(0);
  return <Sound key={n} {...p} at={at} retry={() => setN(n + 1)} />;
}
function Sound({ url, label, sticky, onPlaying, at, retry }: PlayerProps & { at: React.RefObject<number>; retry(): void }) {
  const { src, error, setError } = useMedia(url);
  if (error) return <div className="note bad stack" role="alert"><p>{error}</p><button className="btn plain" onClick={retry}>{tr("Qayta urinish")}</button></div>;
  return <div className={sticky ? "card audio" : ""}><audio controls controlsList="nodownload" preload="metadata" src={src} aria-label={label}
    onLoadedMetadata={(e) => { if (at.current) e.currentTarget.currentTime = at.current; }} onTimeUpdate={(e) => { at.current = e.currentTarget.currentTime; }}
    onError={() => { onPlaying?.(false); setError(src?.startsWith("blob:") ? tr("Bu qurilma audioni ocha olmadi. Boshqa telefon yoki kompyuterda ochib ko'ring.") : tr("Audio ochilmadi. Internetni tekshirib, qayta urinib ko'ring.")); }}
    onPlay={() => onPlaying?.(true)} onPause={() => onPlaying?.(false)} onEnded={() => { at.current = 0; onPlaying?.(false); }} /></div>;
}
const audioUrl = (a: { content: TestContent; test_id: string }) => a.content.audio === "db" ? `/api/audio?test=${encodeURIComponent(a.test_id)}` : a.content.audio!;

/* ---------- test ishlash ---------- */

type Sig = Partial<Record<"away" | "awaySec" | "pastes" | "typed" | "bulk" | "uploads", number>>;
const PASTE = key("Tayyor matn qo'yib bo'lmaydi. Javobni o'zingiz yozing.");
/** Eski va yangi matn orasida paydo bo'lgan bo'lak */
function added(old: string, v: string) {
  let a = 0, b = 0;
  while (a < old.length && old[a] === v[a]) a++;
  while (b < old.length - a && b < v.length - a && old[old.length - 1 - b] === v[v.length - 1 - b]) b++;
  return v.slice(a, v.length - b);
}

function Runner({ a, onSent, onDone }: { a: A; onSent(): void; onDone(): Promise<void> }) {
  const { toast, tab, levelUp } = useShell();
  const key = `vip-answers-${a.id}`;
  const [answers, setAnswers] = useState<Record<string, string>>(() => {
    const locked = Object.fromEntries(Object.keys(a.checked).map((k) => [k, a.answers[k]])); // tekshirilgan javob o'zgarmaydi
    try { return { ...a.answers, ...JSON.parse(localStorage.getItem(key) ?? "{}"), ...locked }; } catch { return a.answers; }
  });
  const [seconds, setSeconds] = useState(a.seconds);
  const [recorded, setRecorded] = useState<number[]>(a.recordings);
  const [fail, setFail] = useState<{ status?: number; message: string }>();
  const [confirm, setConfirm] = useState(false);
  const [recording, setRecording] = useState(false);
  const cur = useRef(answers), active = useRef(0), touched = useRef(0), playing = useRef(false), rec = useRef(false);
  const chain = useRef<Promise<unknown>>(Promise.resolve()), dirty = useRef<ReturnType<typeof setTimeout>>(undefined), done = useRef(false);
  const c = a.content;
  // Ish qanday bajarilayotgani: yuborilmagan belgilar telefonda saqlanib turadi
  const sigKey = `vip-signs-${a.id}`;
  const sig = useRef<Sig>({}), leftAt = useRef(0), picker = useRef(false), ownClip = useRef(""), before = useRef<string[]>([]), cutting = useRef(false);
  const note = useCallback((d: Sig) => {
    for (const [k, v] of Object.entries(d) as [keyof Sig, number][]) sig.current[k] = (sig.current[k] ?? 0) + v;
    try { localStorage.setItem(sigKey, JSON.stringify(sig.current)); } catch { /* xotira to'la */ }
  }, [sigKey]);
  useEffect(() => { try { sig.current = JSON.parse(localStorage.getItem(sigKey) ?? "{}"); } catch { sig.current = {}; } }, [sigKey]);

  const end = useCallback(() => { done.current = true; clearTimeout(dirty.current); localStorage.removeItem(key); localStorage.removeItem(sigKey); }, [key, sigKey]);
  const finished = useRef(onDone);
  useEffect(() => { finished.current = onDone; });

  // Saqlashlar navbat bilan ketadi, eski javob yangisini bosib yubormaydi
  const save = useCallback((keepalive = false) => {
    clearTimeout(dirty.current);
    const p = chain.current.catch(() => {}).then(async () => {
      if (done.current) return;
      const spent = active.current, snapshot = cur.current;
      const signs = sig.current;
      active.current = 0; sig.current = {};
      try {
        await api("save", { id: a.id, answers: snapshot, active: spent, signals: signs }, keepalive);
        if (Object.keys(sig.current).length) localStorage.setItem(sigKey, JSON.stringify(sig.current)); else localStorage.removeItem(sigKey);
        if (snapshot === cur.current) localStorage.removeItem(key);
        setFail(undefined);
      } catch (e) {
        const { status, message } = e as Error & { status?: number };
        // 409: ish allaqachon topshirilgan, natija ochiladi. 404: o'qituvchi vazifani bekor qilgan.
        if (status === 409) { end(); void finished.current(); } else { if (status === 404) end(); else { active.current += spent; note(signs); } setFail({ status, message }); }
        throw e;
      }
    });
    chain.current = p; p.catch(() => {});
    return p;
  }, [a.id, key, sigKey, note, end]);

  useEffect(() => {
    touched.current = Date.now();
    const touch = () => { touched.current = Date.now(); };
    const evs = ["pointerdown", "keydown", "scroll"] as const;
    evs.forEach((e) => addEventListener(e, touch, { passive: true }));
    let n = 0;
    // Faqat haqiqiy dars vaqti: ilova ochiq va oxirgi 90 soniyada harakat, audio yoki yozuv bor
    const t = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (playing.current || rec.current || Date.now() - touched.current < 90000) { active.current++; setSeconds((s) => s + 1); }
      if (++n % 30 === 0 && active.current) void save().catch(() => {});
    }, 1000);
    // Ilovadan chiqish: audio fayl tanlash oynasi va 3 soniyadan qisqa chalg'ishlar sanalmaydi
    const leave = () => { if (!leftAt.current) leftAt.current = Date.now(); };
    const come = () => {
      const s = leftAt.current ? (Date.now() - leftAt.current) / 1000 : 0; leftAt.current = 0;
      if (s >= 3 && !picker.current) note({ away: 1, awaySec: Math.round(s) });
      picker.current = false;
    };
    const hide = () => { if (document.visibilityState === "hidden") { leave(); void save(true).catch(() => {}); } else come(); };
    document.addEventListener("visibilitychange", hide);
    const tg = wa()?.initData ? wa() : undefined;
    tg?.onEvent("deactivated", leave); tg?.onEvent("activated", come);
    if (wa()?.initData) wa()?.enableClosingConfirmation();
    return () => {
      clearInterval(t); evs.forEach((e) => removeEventListener(e, touch)); document.removeEventListener("visibilitychange", hide);
      tg?.offEvent("deactivated", leave); tg?.offEvent("activated", come);
      if (!done.current) void save(true).catch(() => {});
      if (wa()?.initData) wa()?.disableClosingConfirmation();
    };
  }, [save, note]);

  const set = (k: string, v: string) => {
    const next = { ...cur.current, [k]: v };
    cur.current = next; setAnswers(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* xotira to'la */ }
    clearTimeout(dirty.current); dirty.current = setTimeout(() => void save().catch(() => {}), 4000);
  };
  const refuse = () => { note({ pastes: 1 }); toast(tr(PASTE)); };
  /** Matn o'quvchining o'zinikimi: javoblarida bor, o'zi nusxalagan yoki avval yozib o'chirgan (bekor qilish tugmasi) */
  const isOwn = (t: string) => { const x = t.replace(/\r\n/g, "\n").trim(); return !!x && [ownClip.current, ...before.current, ...Object.values(cur.current)].some((y) => y.includes(x)); };
  /** Yozma javob: bir zumda paydo bo'lgan uzun matn qabul qilinmaydi */
  const type = (k: string, v: string) => {
    const old = cur.current[k] ?? "", grow = v.length - old.length, own = grow > 25 && isOwn(added(old, v));
    if (grow > 60 && !own) { refuse(); return; }
    if (grow > 25 && !own) note({ bulk: 1 }); else if (grow > 0 && !own) note({ typed: grow });
    if (grow < 0 && !cutting.current) before.current = [...before.current.slice(-29), old];
    cutting.current = grow < 0;
    set(k, v);
  };
  // O'zi yozgan gapning joyini almashtirish mumkin, chetdan matn qo'yish mumkin emas
  const guard = {
    onPaste: (e: React.ClipboardEvent) => { if (!isOwn(e.clipboardData.getData("text"))) { e.preventDefault(); refuse(); } },
    onDrop: (e: React.DragEvent) => { if (!isOwn(e.dataTransfer.getData("text"))) { e.preventDefault(); refuse(); } },
    onCut: (e: React.ClipboardEvent<HTMLTextAreaElement | HTMLInputElement>) => { const t = e.currentTarget; ownClip.current = t.value.slice(t.selectionStart ?? 0, t.selectionEnd ?? 0); },
    onCopy: (e: React.ClipboardEvent<HTMLTextAreaElement | HTMLInputElement>) => { const t = e.currentTarget; ownClip.current = t.value.slice(t.selectionStart ?? 0, t.selectionEnd ?? 0); },
  };
  const submit = async () => {
    await save();
    const { level } = await api<{ level: { from: Cefr; to: Cefr | null } | null }>("submit", { id: a.id });
    end(); buzz("success"); onSent();
    await onDone(); window.scrollTo(0, 0);
    // Imtihondan o'tdi: yangi daraja butun ekranda chiqadi
    if (level?.to) { noteLevel(a.user_id, level.to); levelUp(level.to, level.from); }
  };
  const [checked, setChecked] = useState(a.checked), [checking, setChecking] = useState(false);
  const check = async (i: number, el: Element | null) => {
    const answer = cur.current[i];
    setChecking(true);
    try {
      const { ok } = await api<{ ok: boolean }>("check", { id: a.id, n: i, answer });
      cur.current = { ...cur.current, [i]: answer }; setAnswers(cur.current); // javob kelguncha o'zgartirilgan bo'lsa, tekshirilgani qoladi
      setChecked((c) => ({ ...c, [i]: ok })); buzz(ok ? "success" : "error"); if (ok) sparks(el);
    } catch (e) { toast((e as Error).message); } finally { setChecking(false); }
  };

  const qs = c.questions ?? [];
  const isAuto = auto(a.skill);
  const count = isAuto ? qs.filter((_, i) => answers[i]?.trim()).length : a.skill === "speaking" ? recorded.length : 0;
  const size = wordCount(answers.essay ?? ""), part = a.skill === "writing" ? size / (c.minWords || 100) : count / (qs.length || 1);
  const missing = a.skill === "writing" ? size < (c.minWords ?? 0) && tr("Matnda {n} ta so'z bor, kamida {min} ta kerak.", { n: size, min: c.minWords! })
    : count < qs.length && tr(isAuto ? "{n} ta savolga javob berilmagan." : "{n} ta savolga javob yozilmagan.", { n: qs.length - count });
  const practice = isAuto && !a.assignment_id && !isFinal(a.test_id);

  if (fail?.status === 404) return <><h1>{tr(a.title)}</h1><p className="note warn" role="alert">{fail.message}</p><button className="btn full" onClick={() => tab("home")}>{tr("Bosh sahifaga")}</button></>;
  return (
    <>
      <div className="top"><div className="row between">
        <span className="tight"><h3>{tr(a.title)}</h3><span className="small mute num">{a.skill === "writing" ? tr("{n} so'z", { n: size }) : tr(isAuto ? "{n}/{total} javob" : "{n}/{total} yozildi", { n: count, total: qs.length })}</span></span>
        <span className="tag num" aria-label={tr("Sarflangan vaqt")}>{clock(seconds)} / {a.minutes}:00</span>
      </div><Meter value={part * 100} color={part >= 1 ? "var(--good)" : undefined} /></div>
      <p className="small mute">{tr("Ishni o'zingiz bajaring. Ilovadan chiqish va tayyor matn qo'yishga urinish o'qituvchiga ko'rinadi.")}{practice && ` ${tr("Bu mashq: javobni belgilab, Tekshirish ni bossangiz, to'g'riligini darhol bilasiz. Tekshirilgan javob o'zgarmaydi.")}`}</p>
      {a.skill === "listening" && c.audio && <Player sticky url={audioUrl(a)} label={a.title} onPlaying={(v) => { playing.current = v; }} />}
      {!!c.tips?.length && <details className="card"><summary><b>{tr("Maslahatlar")}</b></summary><ul className="small" style={{ paddingLeft: 20, marginBottom: 0 }}>{c.tips.map((t) => <li key={t}>{t}</li>)}</ul></details>}
      {c.passage && (a.skill === "grammar" ? <details className="card" open><summary><b>{tr("Qoida")}</b></summary><div className="passage" style={{ marginTop: 12 }}>{c.passage}</div></details>
        : <article className="card passage nocopy" lang="en">{c.passage}</article>)}
      {c.cue && <article className="card passage nocopy" lang="en">{c.cue}</article>}

      {a.skill === "writing" && <>
        <article className="card passage nocopy" lang="en">{c.prompt}</article>
        {c.table && <DataTable t={c.table} />}
        <label className="field">{tr("Javobingiz")}<textarea className="essay" lang="en" spellCheck={false} autoCorrect="off" value={answers.essay ?? ""} {...guard} onChange={(e) => type("essay", e.target.value)} placeholder="Write your answer here" /></label>
      </>}

      {isAuto && <div className="stack">{qs.map((q, i) => { const mark = checked[i], done = mark !== undefined, tone = done ? (mark ? " right" : " wrong") : ""; return <Fragment key={i}>
        {q.section && <p className="note">{q.section}</p>}
        <div className="card stack" data-q={i}>
          {q.options ? <fieldset className="nocopy" disabled={done}><legend lang="en">{i + 1}. {q.prompt}</legend><div className="stack" style={{ gap: 8 }}>{q.options.map((o) =>
            <label key={o} className={`opt${answers[i] === o ? tone : ""}`} lang="en"><input type="radio" name={`q${i}`} checked={answers[i] === o} onChange={() => { buzz("tick"); set(String(i), o); }} />{o}</label>)}</div></fieldset>
            : <label className="stack"><b lang="en">{i + 1}. {q.prompt}</b><input lang="en" className={tone.trim()} readOnly={done} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder={tr("Javob")} value={answers[i] ?? ""} {...guard} onChange={(e) => type(String(i), e.target.value)} /></label>}
          {done ? <p className={`verdict small${tone}`} role="status">{mark ? <><Check size={18} aria-hidden />{tr("To'g'ri!")}</> : <><X size={18} aria-hidden />{tr("Xato. To'g'ri javobni topshirgandan keyin ko'rasiz.")}</>}</p>
            : practice && answers[i]?.trim() && <button className="btn soft sm" disabled={checking} onClick={(e) => void check(i, e.currentTarget)}>{tr("Tekshirish")}</button>}
        </div></Fragment>; })}</div>}

      {a.skill === "speaking" && <div className="stack">{qs.map((q, i) => <div key={i} className="card stack">
        <b lang="en">{i + 1}. {q.prompt}</b>
        <Recorder attempt={a.id} n={i} q={q} has={recorded.includes(i)} blocked={recording} onActive={(v) => { rec.current = v; setRecording(v); }} onPick={() => { picker.current = true; }} onUpload={() => note({ uploads: 1 })}
          onSaved={() => setRecorded((r) => (r.includes(i) ? r : [...r, i]))} />
      </div>)}</div>}

      {fail && <p className="note warn float" role="alert">{fail.status ? `${fail.message} ${tr("Javoblaringiz shu telefonda saqlangan.")}` : tr("Internet yo'q. Javoblar shu telefonda turibdi, ulanish tiklangach yuboriladi.")}</p>}
      <button className="btn full" disabled={recording} onClick={() => setConfirm(true)}>{tr("Topshirish")}</button>
      {confirm && <Confirm safe title={tr("Ishni topshirasizmi?")} text={[missing, tr("Topshirgandan keyin javoblarni o'zgartirib bo'lmaydi.")].filter(Boolean).join(" ")} action={tr("Topshirish")} onYes={submit} onClose={() => setConfirm(false)} />}
    </>
  );
}

function Recorder({ attempt, n, q, has, blocked, onActive, onPick, onUpload, onSaved }: { attempt: number; n: number; q: Question; has: boolean; blocked: boolean; onActive(v: boolean): void; onPick(): void; onUpload(): void; onSaved(): void }) {
  const { toast } = useShell();
  const [phase, setPhase] = useState<"idle" | "prep" | "rec" | "saving">("idle");
  const [left, setLeft] = useState(0);
  const [version, setVersion] = useState(0);
  const [level, setLevel] = useState(0), [quiet, setQuiet] = useState(false);
  const stopMeter = useRef<() => void>(undefined);
  const [failed, setFailed] = useState<{ blob: Blob; file: boolean }>();
  const mr = useRef<MediaRecorder>(undefined), timer = useRef<ReturnType<typeof setInterval>>(undefined), gone = useRef(false);
  const url = `/api/recording?attempt=${attempt}&question=${n}`;
  const limit = q.seconds ?? 60;

  useEffect(() => { gone.current = false; return () => { gone.current = true; clearInterval(timer.current); stopMeter.current?.(); if (mr.current?.state === "recording") mr.current.stop(); }; }, []);
  const countdown = (from: number, end: () => void) => {
    clearInterval(timer.current); setLeft(from);
    const stopAt = Date.now() + from * 1000;
    timer.current = setInterval(() => { const l = Math.ceil((stopAt - Date.now()) / 1000); setLeft(Math.max(0, l)); if (l <= 0) { clearInterval(timer.current); end(); } }, 250);
  };
  const send = async (blob: Blob, file = false) => {
    setPhase("saving"); setFailed(undefined);
    try { await upload(url, blob); if (file) onUpload(); onSaved(); setVersion((v) => v + 1); }
    catch (e) { setFailed({ blob, file }); toast((e as Error).message); }
    setPhase("idle"); onActive(false);
  };
  const record = async () => {
    onActive(true);
    let stream: MediaStream;
    // Aks-sado filtri o'chiq: u iPhone'da ovozni juda pasaytirib yuborishi mumkin
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true } }); }
    catch { onActive(false); setPhase("idle"); toast(tr("Mikrofonga ruxsat berilmadi. Telefon sozlamasidan Telegram'ga mikrofon ruxsatini bering yoki audio fayl yuklang.")); return; }
    if (gone.current) { stream.getTracks().forEach((t) => t.stop()); return; }
    try {
      const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((t) => MediaRecorder.isTypeSupported(t));
      const r = new MediaRecorder(stream, { mimeType: type, audioBitsPerSecond: 48000 });
      const parts: Blob[] = [];
      r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
      r.onstop = () => { clearInterval(timer.current); stopMeter.current?.(); stream.getTracks().forEach((t) => t.stop()); void send(new Blob(parts, { type: r.mimeType || type })); };
      mr.current = r; r.start(1000); setPhase("rec"); setQuiet(false); setLevel(0);
      // Oxirgi 4 soniyada ovoz juda past bo'lsa, ogohlantiramiz
      let last = 0; const recent: number[] = [];
      stopMeter.current = meter(stream, (v) => {
        if (v < 0) return;
        recent.push(v); if (recent.length > 40) recent.shift();
        if (Date.now() - last < 200) return;
        last = Date.now(); setLevel(Math.min(1, Math.sqrt(v) * 2)); setQuiet(recent.length === 40 && Math.max(...recent) < 0.02);
      });
      countdown(limit, () => r.state === "recording" && r.stop());
    } catch { stream.getTracks().forEach((t) => t.stop()); onActive(false); setPhase("idle"); toast(tr("Bu telefonda ovoz yozib bo'lmadi. Audio fayl yuklang.")); }
  };
  const begin = () => { if (q.prep && !has) { onActive(true); setPhase("prep"); countdown(q.prep, () => void record()); } else void record(); };

  if (phase === "prep") return <div className="note stack"><p>{tr("Tayyorlaning:")}{" "}<b className="num">{clock(left)}</b></p><button className="btn full" onClick={() => { clearInterval(timer.current); void record(); }}>{tr("Hoziroq gapirish")}</button></div>;
  if (phase === "rec") return <div className="stack"><div className="row"><span className="rec" aria-hidden /><span role="timer">{tr("Yozilmoqda, qoldi:")}{" "}<b className="num">{clock(left)}</b></span></div>
    <Meter fast value={level * 100} color={quiet ? "var(--warn)" : "var(--good)"} />
    <p className="small mute" role="status">{quiet ? tr("Ovozingiz past chiqyapti. Telefonni yaqinroq tuting yoki balandroq gapiring.") : tr("Telefonni og'zingizdan 15–20 sm uzoqda tuting.")}</p>
    <button className="btn danger full" onClick={() => mr.current?.state === "recording" && mr.current.stop()}><Square size={18} aria-hidden />{tr("To'xtatish")}</button></div>;
  if (phase === "saving") return <p className="mute">{tr("Saqlanmoqda…")}</p>;
  return <div className="stack">
    {failed && <button className="btn full" disabled={blocked} onClick={() => { onActive(true); void send(failed.blob, failed.file); }}>{tr("Qayta yuborish")}</button>}
    {has && <Player key={version} url={url} label={tr("{n}-javob yozuvi", { n: n + 1 })} />}
    <button className={`btn full${has ? " plain" : " soft"}`} disabled={blocked} onClick={begin}><Mic size={18} aria-hidden />{has ? tr("Qayta yozish") : tr("Javobni yozish ({time} gacha)", { time: clock(limit) })}</button>
    {!has && <label className="link small file">{tr("Yoki tayyor audio fayl yuklash")}<input type="file" accept="audio/*" disabled={blocked} onClick={onPick} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) { onActive(true); void send(f, true); } }} /></label>}
  </div>;
}

/* ---------- natija ---------- */

/** Topshirilgan ish haqidagi savol matni */
const about = (c: TestContent, ...lines: string[]) => [tr("Men ingliz tilini o'rganyapman. Bu testni topshirib bo'ldim, xatomni tushunmoqchiman."), ...lines, c.passage ?? c.transcript ? `${tr("Matn")}:\n${c.passage ?? c.transcript}` : ""].filter(Boolean).join("\n\n");

function Result({ a, role, reload, sent }: { a: A; role: Role; reload(): Promise<void>; sent: boolean }) {
  const { back } = useShell();
  const [onlyWrong, setOnlyWrong] = useState(false);
  const c = a.content, teacher = role === "teacher", part = a.marks && a.total ? a.correct! / a.total : null;
  // Tabrik: hozir topshirilgan testda 80 foizdan yuqori yoki o'qituvchi qo'ygan yaxshi baho birinchi marta ochilganda
  useEffect(() => { if (!teacher && (part !== null ? sent && part >= .8 : a.praise && remember(`vip-praise-${a.id}`, String(a.band)) !== String(a.band))) confetti(); }, [teacher, sent, part, a.praise, a.id, a.band]);
  const course = teacher ? null : courseId(a.test_id), low = !!course && part !== null && part * 100 < (course.exam ? EXAM_PASS : PASS), { go } = useShell(), [busy, run] = useRun();
  const word = teacher ? "" : course?.exam && part !== null ? (low ? tr("O'tish uchun {pass}% kerak. Xatolarni ko'rib chiqing, ertaga yana urinasiz.", { pass: EXAM_PASS }) : tr("Imtihondan o'tdingiz. Zo'r!"))
    : low ? tr("Kamida {pass}% kerak. Izohlarni o'qib, qayta ishlang.", { pass: PASS }) : part === null ? (a.praise === "target" ? tr("Maqsadingizga yetdingiz. Zo'r!") : a.praise ? tr("Bu eng yaxshi natijangiz. Zo'r!") : "")
    : part === 1 ? tr("Hammasi to'g'ri. Zo'r!") : part >= .8 ? tr("Zo'r natija!") : part >= .5 ? tr("Yaxshi. Xatolaringizni ko'rib chiqing.") : tr("Bu safar qiyin bo'ldi. Izohlarni o'qib, yana urinib ko'ring.");
  const spent = tr("Sarflangan vaqt: {time}", { time: duration(a.seconds) });
  return (
    <>
      <div className="tight"><h1>{tr(a.title)}</h1><p className="mute">{teacher ? `${a.student}. ` : ""}{SKILL[a.skill]}{a.submitted_at ? `, ${when(a.submitted_at)}` : ""}</p>
        {teacher && a.status !== "graded" && <p className="small mute">{spent}</p>}
        {a.late && <span><span className="tag bad">{tr("Muddatidan keyin topshirilgan")}</span></span>}</div>

      {a.status === "in_progress" && <p className="note">{tr("O'quvchi bu ishni hali topshirmagan.")}</p>}
      {a.status === "submitted" && !teacher && <p className="note">{tr("Ishingiz o'qituvchiga yuborildi. Baholangach, botdan xabar keladi.")}</p>}
      {a.status === "graded" && <section className="hero">
        <div className="row" style={{ gap: 18 }}>{part !== null && <Ring value={part * 100}><b className="num"><Count to={a.correct!} />/{a.total}</b><small>{tr("to'g'ri")}</small></Ring>}
          <div className="tight grow">{a.band !== null && <><span className="mute">{a.marks ? tr("Taxminiy band") : tr("Band")}</span><p className="band num"><Count to={a.band} digits={1} /></p></>}{word && <h2>{word}</h2>}</div></div>
        <p className="small mute">{spent}.{a.marks && a.band !== null ? ` ${tr("Band qisqa testdan hisoblangan, haqiqiy imtihonda farq qilishi mumkin.")}` : ""}</p>
      </section>}
      {teacher && a.status !== "in_progress" && <Independence i={a.integrity} />}
      {a.comment && <section className="card stack"><h2>{tr("O'qituvchi izohi")}</h2><p className="pre">{a.comment}</p></section>}

      {a.skill === "writing" && <>
        <details className="card"><summary><b>{tr("Topshiriq")}</b></summary><p className="pre" lang="en" style={{ marginTop: 12 }}>{c.prompt}</p></details>
        {c.table && <DataTable t={c.table} />}
        <section className="stack"><div className="row between"><h2>{teacher ? tr("O'quvchi matni") : tr("Matningiz")}</h2><span className="tag num">{tr("{n} so'z", { n: wordCount(a.answers.essay ?? "") })}</span></div><article className="card passage" lang="en">{a.answers.essay || tr("Matn yozilmagan.")}</article></section>
      </>}
      {a.skill === "speaking" && <>
        {c.cue && <article className="card passage" lang="en">{c.cue}</article>}
        <section className="stack"><h2>{tr("Ovozli javoblar")}</h2>{c.questions?.map((q, i) => <div key={i} className="card stack"><b lang="en">{i + 1}. {q.prompt}</b>
          {a.recordings.includes(i) ? <Player url={`/api/recording?attempt=${a.id}&question=${i}`} label={tr("{n}-javob", { n: i + 1 })} /> : <span className="small mute">{tr("Yozuv yo'q")}</span>}</div>)}</section>
      </>}
      {c.model && a.status !== "in_progress" && <details className="card"><summary><b>{tr("Namuna javob")}</b></summary><p className="passage" lang="en" style={{ marginTop: 12 }}>{c.model}</p></details>}
      {low && !course!.exam && <button className="btn full" disabled={busy} onClick={() => run(async () => { const r = await api("start", { testId: a.test_id }); back(); go({ name: "attempt", id: r.id }); })}>{tr("Qayta ishlash")}</button>}

      {teacher && a.status !== "in_progress" && !a.marks && <Grading a={a} reload={reload} />}

      {a.marks && <section className="stack">
        {a.skill === "listening" && c.audio && <Player url={audioUrl(a)} label={a.title} />}
        {c.transcript && <details className="card"><summary><b>{tr("Audio matni")}</b></summary><p className="passage" lang="en" style={{ marginTop: 12 }}>{c.transcript}</p></details>}
        {c.passage && <details className="card"><summary><b>{a.skill === "grammar" ? tr("Qoida") : tr("Matn")}</b></summary><p className="passage" lang={a.skill === "grammar" ? undefined : "en"} style={{ marginTop: 12 }}>{c.passage}</p></details>}
        <div className="row between wrap"><h2>{tr("Javoblar")}</h2>{a.correct !== a.total && <label className="check small"><input type="checkbox" checked={onlyWrong} onChange={(e) => setOnlyWrong(e.target.checked)} />{tr("Faqat xatolar")}</label>}</div>
        {a.marks.map((m, i) => { const q = c.questions![i]; return (onlyWrong && m.ok) ? null : <div key={i} className="card stack">
          <div className="row between" style={{ alignItems: "flex-start" }}><b lang="en" className="grow">{i + 1}. {q.prompt}</b><span className={`tag pop ${m.ok ? "good" : "bad"}`} style={{ animationDelay: `${.2 + Math.min(i, 12) * .08}s` }}>{m.ok ? <><Check size={14} aria-hidden />{tr("To'g'ri")}</> : <><X size={14} aria-hidden />{tr("Xato")}</>}</span></div>
          {!m.ok && <p className="opt wrong"><span>{teacher ? tr("Javobi") : tr("Javobingiz")}: <b lang="en">{m.given || tr("javob yo'q")}</b></span></p>}
          <p className="opt right"><span>{tr("To'g'ri javob:")}{" "}<b lang="en">{m.answer}</b></span></p>
          {m.explain && <p className="small">{m.explain}</p>}
          {!teacher && !m.ok && <AskChat label={tr("ChatGPT'dan so'rash")} text={about(c, `${tr("Savol:")} ${q.prompt}`, q.options ? `${tr("Variantlar:")} ${q.options.join(" / ")}` : "", `${tr("Mening javobim:")} ${m.given || tr("javob bermadim")}\n${tr("To'g'ri javob:")} ${m.answer}`)} />}
        </div>; })}
      </section>}
      {!teacher && a.skill === "writing" && <AskChat className="btn soft full" label={tr("Matnimni ChatGPT'da tekshirish")} text={about(c, `${tr("Topshiriq")}:\n${c.prompt}${c.table ? `\n${JSON.stringify(c.table)}` : ""}`, `${tr("Mening matnim:")}\n${a.answers.essay ?? ""}`, tr("Xatolarimni ko'rsating."))} />}
      {!teacher && a.skill === "speaking" && <AskChat className="btn soft full" label={tr("Savollarni ChatGPT'dan so'rash")} text={about(c, c.cue ?? "", `${tr("Savollar")}:\n${c.questions?.map((x) => x.prompt).join("\n") ?? ""}`, tr("Bu savollarga qanday yaxshi javob berish mumkin?"))} />}
      {!teacher && <button className="btn plain full" onClick={back}>{tr("Tayyor")}</button>}
    </>
  );
}

function Independence({ i }: { i?: Integrity | null }) {
  return <section className="card stack"><div className="row between"><h2>{tr("Mustaqillik")}</h2><IntegrityTag i={i} /></div>
    {!i ? <p className="small mute">{tr("Bu ish kuzatuv qo'shilishidan oldin bajarilgan.")}</p> : i.reasons.length
      ? <><ul style={{ margin: 0, paddingLeft: 20 }}>{i.reasons.map((r) => <li key={r}>{r}</li>)}</ul><p className="small mute">{tr("Bu isbot emas. Ish haqida bir-ikkita og'zaki savol bering.")}</p></>
        : <p className="small mute">{tr("Shubhali belgi yo'q. Boshqa telefondan qarab yozilgan bo'lsa, ilova buni ko'ra olmaydi.")}</p>}</section>;
}

function Review({ r }: { r: AiReview }) {
  return <section className="card stack" style={{ gap: 16 }}>
    <div className="row between"><h2>{tr("AI tahlili")}</h2><span className="tag num">{tr("Taxminiy band")} {r.band.toFixed(1)}</span></div>
    <p>{r.summary}</p>
    {r.authorship && <div className="note stack"><h3>{tr("O'zi yozganmi?")}</h3><p>{r.authorship}</p>{!!r.questions?.length && <><b>{tr("Og'zaki so'rab ko'ring")}</b><ul lang="en" style={{ margin: 0, paddingLeft: 20 }}>{r.questions.map((x) => <li key={x}>{x}</li>)}</ul></>}</div>}
    {r.criteria.map((c) => <div key={c.name} className="tight"><div className="row between"><h3 lang="en">{c.name}</h3><b className="num">{c.band.toFixed(1)}</b></div><p className="small">{c.comment}</p></div>)}
    {r.errors.length > 0 && <div className="stack"><h3>{tr("Tuzatishlar")}</h3>{r.errors.map((e, i) => <div key={i} className="tight"><p lang="en"><s className="mute">{e.wrong}</s></p><p lang="en"><b>{e.right}</b></p><p className="small mute">{e.why}</p></div>)}</div>}
    {r.transcript && <details><summary><b>{tr("Nutq matni")}</b></summary><p className="pre small" lang="en" style={{ marginTop: 8 }}>{r.transcript}</p></details>}
  </section>;
}

const BANDS = Array.from({ length: 12 }, (_, i) => 3.5 + i / 2);
function Grading({ a, reload }: { a: A; reload(): Promise<void> }) {
  const { back, toast } = useShell();
  const [band, setBand] = useState<number | null>(a.band);
  const [comment, setComment] = useState(a.comment ?? "");
  const [ai, runAi] = useRun();
  const [busy, run] = useRun();
  return <>
    {a.ai_review && <Review r={a.ai_review} />}
    {a.ai && <button className="btn soft full" disabled={ai} onClick={() => runAi(async () => { const r = await api<AiReview>("aiReview", { id: a.id }); setBand((b) => b ?? r.band); await reload(); })}>
      {ai ? tr("AI tekshirmoqda, bir daqiqagacha vaqt oladi…") : a.ai_review ? tr("AI bilan qayta tekshirish") : tr("AI bilan tekshirish")}</button>}
    {a.skill === "writing" && <FreeAi action="attemptPrompt" id={a.id} />}
    <section className="card stack"><h2>{tr("Yakuniy baho")}</h2>
      <div className="bands" role="group" aria-label={tr("Band")}>{[...BANDS.filter((b) => b <= 9)].map((b) => <button key={b} className="num" aria-pressed={band === b} onClick={() => setBand(b)}>{b.toFixed(1)}</button>)}</div>
      <label className="field"><small>{tr("Pastroq band")}</small><select value={band !== null && band < 3.5 ? band : ""} onChange={(e) => e.target.value !== "" && setBand(Number(e.target.value))}><option value="">{tr("Tanlanmagan")}</option>{[0, 1, 1.5, 2, 2.5, 3].map((b) => <option key={b} value={b}>{b.toFixed(1)}</option>)}</select></label>
      <label className="field">{tr("Izoh")}<textarea value={comment} onChange={(e) => setComment(e.target.value)} placeholder={tr("Nimasi yaxshi, nimani tuzatish kerak?")} /></label>
      <button className="btn full" disabled={busy || band === null} onClick={() => run(async () => { await api("grade", { id: a.id, band, comment }); buzz("success"); toast(tr("Baho saqlandi, o'quvchiga xabar yuborildi.")); back(); })}>{tr("Bahoni yuborish")}</button>
    </section>
    <Unsaved when={band !== a.band || comment.trim() !== (a.comment ?? "")} />
  </>;
}
