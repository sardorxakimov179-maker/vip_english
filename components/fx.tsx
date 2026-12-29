"use client";
import { ArrowRight } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { buzz, still, tr } from "@/lib/client";
import names from "@/content/names.json";
import { LEVELS, LEVEL_INFO, type Cefr } from "@/lib/levels";

/* Animatsiyalar. Hammasi "harakatni kamaytirish" yoqilgan telefonda o'chadi: CSS dagilari globals.css da, shu yerdagilari still() orqali. */

/* ---------- konfetti va uchqun ---------- */

interface Bit { x: number; y: number; vx: number; vy: number; a: number; va: number; w: number; h: number; c: string; t: number; life: number }
const COLORS = ["#ffc83d", "#5f70f7", "#1fa292", "#de5f87", "#ffe28a"];
const any = (from: number, to: number) => from + Math.random() * (to - from);
let bits: Bit[] = [], canvas: HTMLCanvasElement | undefined;

function fly(more: Bit[]) {
  if (still()) return;
  bits.push(...more);
  if (canvas) return;
  const el = document.createElement("canvas"), k = Math.min(2, devicePixelRatio || 1), c = el.getContext("2d");
  if (!c) return;
  canvas = el; el.className = "fx"; el.width = innerWidth * k; el.height = innerHeight * k; document.body.append(el);
  let last = performance.now();
  const step = (now: number) => {
    const dt = Math.min(.04, (now - last) / 1000); last = now;
    c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, innerWidth, innerHeight);
    bits = bits.filter((b) => (b.t += dt) < b.life && b.y < innerHeight + 30);
    for (const b of bits) {
      b.vx *= 1 - 1.5 * dt; b.vy = b.vy * (1 - 1.5 * dt) + 1000 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt;
      c.save(); c.globalAlpha = Math.min(1, (b.life - b.t) * 3); c.fillStyle = b.c;
      c.translate(b.x, b.y); c.rotate(b.a); c.scale(1, Math.cos(b.t * 8 + b.va)); c.fillRect(-b.w / 2, -b.h / 2, b.w, b.h); c.restore();
    }
    if (bits.length) requestAnimationFrame(step); else { el.remove(); canvas = undefined; }
  };
  requestAnimationFrame(step);
}
const bit = (x: number, y: number, angle: number, speed: number, size: number, life: number): Bit =>
  ({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, a: any(0, 6), va: any(-9, 9), w: size, h: size * any(.45, 1), c: COLORS[Math.floor(any(0, COLORS.length))], t: 0, life });

/** Katta yutuq: ekranning ikki chetidan otiladi */
export const confetti = () => fly([0, 1].flatMap((side) => Array.from({ length: 45 }, () =>
  bit(side ? innerWidth : 0, innerHeight * .62, side ? any(-2.5, -1.75) : any(-1.4, -.64), any(500, 1250), any(7, 12), any(1.8, 2.8)))));
/** To'g'ri javob: bosilgan joydan kichik uchqunlar */
export function sparks(el?: Element | null) {
  const r = el?.getBoundingClientRect();
  if (r) fly(Array.from({ length: 16 }, () => bit(any(r.left + r.width * .2, r.right - r.width * .2), r.top + r.height / 2, any(-2.9, -.25), any(180, 460), any(5, 8), any(.5, .9))));
}

/* ---------- raqam, chiziq va halqa ---------- */

/** Son sanalib, o'z qiymatiga yetib boradi */
export function Count({ to, digits = 0, ms = 900 }: { to: number; digits?: number; ms?: number }) {
  const [n, set] = useState(0), at = useRef(0);
  useEffect(() => {
    let id = 0;
    const from = at.current, begin = performance.now();
    const step = (now: number) => {
      const p = still() ? 1 : Math.min(1, (now - begin) / ms);
      at.current = from + (to - from) * (1 - (1 - p) ** 3); set(at.current);
      if (p < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [to, ms]);
  return <>{n.toFixed(digits)}</>;
}

/** To'lib boradigan chiziq, `value` foizda */
export const Meter = ({ value, color = "var(--main)", fast }: { value: number; color?: string; fast?: boolean }) =>
  <div className={`meter${fast ? " fast" : ""}`} aria-hidden><i style={{ transform: `translateX(${Math.max(0, Math.min(100, value)) - 100}%)`, background: color }} /></div>;

export function Ring({ value, size = 124, children }: { value: number; size?: number; children: ReactNode }) {
  const r = size / 2 - 6, v = Math.max(0, Math.min(100, value));
  return <span className="ring" style={{ width: size, height: size }}><svg viewBox={`0 0 ${size} ${size}`} aria-hidden><circle cx={size / 2} cy={size / 2} r={r} />
    {v > 0 && <circle className="arc" cx={size / 2} cy={size / 2} r={r} pathLength={100} strokeDasharray={`${v} 100`} />}</svg><span>{children}</span></span>;
}

/* ---------- qahramon ---------- */

/** Logodagi tojli suhbat belgisi. Kam joyda ishlatiladi: birinchi ekran, daraja oshganda, katta yutuqda. */
export function Mascot({ size = 120, happy }: { size?: number; happy?: boolean }) {
  return <svg className={`mascot${happy ? " happy" : ""}`} viewBox="90 140 460 400" width={size} height={size * 400 / 460} aria-hidden>
    <defs><linearGradient id="vip-gold" x1="0" y1="160" x2="0" y2="510" gradientUnits="userSpaceOnUse"><stop stopColor="#ffe28a" /><stop offset=".5" stopColor="#ffc83d" /><stop offset="1" stopColor="#f49d14" /></linearGradient></defs>
    <g className="body">
      <path className="hand" d="M494 372 Q558 362 570 294" fill="none" stroke="#f7ab27" strokeWidth="28" strokeLinecap="round" />
      <path d="M146 236 Q146 206 172 226 L232 272 Q246 283 256 268 L302 192 Q320 164 338 192 L384 268 Q394 283 408 272 L468 226 Q494 206 494 236 L494 406 Q494 446 454 446 L330 446 L258 506 Q238 521 238 496 L238 446 L186 446 Q146 446 146 406 Z" fill="url(#vip-gold)" stroke="url(#vip-gold)" strokeWidth="26" strokeLinejoin="round" />
      <g fill="#1d2470"><ellipse className="eye" cx="262" cy="336" rx="17" ry="23" /><ellipse className="eye" cx="378" cy="336" rx="17" ry="23" /></g>
      {happy ? <path d="M268 380 Q320 392 372 380 Q364 428 320 428 Q276 428 268 380 Z" fill="#1d2470" /> : <path d="M282 384 Q320 416 358 384" fill="none" stroke="#1d2470" strokeWidth="15" strokeLinecap="round" />}
      <g fill="#f08a4b" opacity=".55"><circle cx="214" cy="378" r="17" /><circle cx="426" cy="378" r="17" /></g>
    </g></svg>;
}
export const Splash = () => <main className="splash"><Mascot size={128} /><b>VIP English</b></main>;

/* ---------- daraja ---------- */

export const levelColor = (l: Cefr) => ({ "--lv": `var(--${l.toLowerCase()})` }) as CSSProperties;
/** A1 dan A2 ga o'tganda harf va raqam aylanib almashadi */
export function LevelRoll({ level }: { level: Cefr }) {
  return <span className="roll" role="img" aria-label={level}>{[["A", "B", "C"], ["1", "2"]].map((col, i) =>
    <span key={i} aria-hidden style={{ transform: `translateY(${-col.indexOf(level[i])}em)` }}>{col.map((x) => <b key={x}>{x}</b>)}</span>)}</span>;
}

/** Tanlangan daraja va undagi yutuq */
export const LevelCard = ({ level, note, value, children }: { level: Cefr; note: string; value: number; children?: ReactNode }) =>
  <section className="lvl" style={levelColor(level)}><div className="row"><LevelRoll level={level} /><div className="tight grow"><h2>{tr(LEVEL_INFO[level].name)}</h2><span className="small num">{note}</span></div>{children}</div>
    <Meter value={value} color="#fff" /></section>;

/** Daraja o'zgarganda butun ekranda chiqadi. `from` bo'lmasa, birinchi marta tanlangan. */
export function LevelUp({ from, to, onClose }: { from?: Cefr; to: Cefr; onClose(): void }) {
  const up = !from || LEVELS.indexOf(to) > LEVELS.indexOf(from);
  useEffect(() => {
    if (!up) return;
    const t = setTimeout(() => { confetti(); buzz("success"); }, still() ? 0 : from ? 900 : 450);
    return () => clearTimeout(t);
  }, [up, from]);
  return <div className="levelup" role="dialog" aria-modal="true" aria-labelledby="levelup" style={levelColor(to)}>
    <Mascot size={150} happy={up} />
    <div className="step">{from && <><span className="old">{from}</span><ArrowRight size={28} aria-hidden /></>}<span className="new">{to}</span></div>
    <div className="tight"><h1 id="levelup">{!from ? tr("Boshladik!") : up ? tr("Yangi daraja: {level}!", { level: to }) : tr("Darajangiz: {level}", { level: to })}</h1>
      <p>{!from ? tr("Darajangiz {level}, {name}. Mashq va so'zlar shunga mos beriladi.", { level: to, name: tr(LEVEL_INFO[to].name) })
        : up ? tr("Endi mashqlar biroz qiyinroq bo'ladi. Omad!") : tr("Endi mashqlar osonroq bo'ladi. Istagan payt qaytishingiz mumkin.")}</p></div>
    <div className="stack" style={{ gap: 8, alignItems: "center" }}><span className="small">{tr("Birinchi mavzular")}</span><div className="row wrap" style={{ gap: 6, justifyContent: "center" }}>{names.weeks[to].slice(0, 3).map((w) => <span key={w} className="tag">{tr(w)}</span>)}</div></div>
    <button className="btn full" autoFocus onClick={onClose}>{tr("Davom etish")}</button>
  </div>;
}
