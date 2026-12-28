"use client";
import { ChevronRight, Crown } from "lucide-react";
import type { CSSProperties } from "react";
import { tr } from "@/lib/client";
import { key } from "@/lib/i18n";
import type { Role } from "@/lib/types";
import { Count } from "./fx";
import { Seg, Slide, useData, useKept, useShell } from "./ui";

interface Place { place: number; name: string; score: number; units: number; me: boolean; id?: string }
export interface Rating { locked: boolean; rows: Place[]; me: Place | null; total: number; daysLeft: number }

const LOCKED = key("Reytingda qatnashish uchun guruhga qo'shiling. Havola yoki kodni o'qituvchingiz beradi.");

/** O'rinlar ro'yxati. O'quvchi ro'yxatga sig'masa, o'z o'rni oxirida turadi. */
export function Places({ r, top = 10, skip = 0, empty = tr("Bu hafta hali hech kim o'ynamadi. Birinchi bo'ling!"), onOpen }: { r: Rating; top?: number; skip?: number; empty?: string; onOpen?(p: Place): void }) {
  if (r.locked) return <p className="card mute">{tr(LOCKED)}</p>;
  if (!r.rows.length) return <p className="card mute">{empty}</p>;
  const rows = r.rows.slice(skip, top);
  if (r.me && r.me.place > top) rows.push(r.me);
  if (!rows.length) return null;
  return <div className="list cascade">{rows.map((p, i) => {
    const style = { "--k": Math.min(i, 10) } as CSSProperties;
    const inner = <><span className={`place p${p.place}`}>{p.place}</span><h3 className="grow">{p.name}{p.me && <span className="mute">{" "}{tr("(siz)")}</span>}</h3><b className="num"><Count to={p.score} ms={600} /></b>{onOpen && <ChevronRight size={18} color="var(--mute)" aria-hidden style={{ flex: "none" }} />}</>;
    return onOpen ? <button key={p.place} className="item" style={style} onClick={() => onOpen(p)}>{inner}</button> : <div key={p.place} className={`item${p.me ? " me" : ""}`} style={style}>{inner}</div>;
  })}</div>;
}

/** Birinchi uch o'rin: o'rtada g'olib */
function Podium({ rows }: { rows: Place[] }) {
  return <section className="hero podium" aria-label={tr("Birinchi uch o'rin")}>{[1, 0, 2].map((i) => { const p = rows[i];
    return <div key={i} className={`s${i + 1}`}>{p ? <>{i === 0 && <Crown className="crown" size={26} color="var(--gold)" fill="var(--gold)" aria-hidden />}<span className="face" aria-hidden>{[...p.name][0]}</span>
      <b className="who">{p.name}</b><span className="small mute num">{tr("{n} ta so'z", { n: p.score })}</span></> : <span className="small mute">{tr("Bo'sh o'rin")}</span>}<i aria-label={tr("{place}-o'rin", { place: i + 1 })}>{i + 1}</i></div>; })}</section>;
}

export function RatingPage({ role, unit, title }: { role: Role; unit?: string; title?: string }) {
  const { go } = useShell();
  const [last, setLast] = useKept("rating-last", false);
  const { data, fallback } = useData<Rating>("rating", { last, unit }, true);
  const open = role === "teacher" ? (p: Place) => go({ name: "student", id: p.id }) : undefined;
  return <>
    <div className="tight"><h1>{title ? tr(title) : tr("Haftalik reyting")}</h1><p className="mute">{unit ? tr("Shu unitning 60 soniyalik o'yinidagi eng yaxshi natijalar.") : tr("60 soniyalik o'yinda kim ko'p so'z topdi? Har unitdagi eng yaxshi natija qo'shiladi: ko'proq unit, ko'proq ball.")}</p></div>
    <Seg label={tr("Hafta")} value={last} onChange={setLast} options={[[false, tr("Bu hafta")], [true, tr("O'tgan hafta")]]} />
    <Slide at={last ? 1 : 0}>{!data ? fallback : <>
      {data.rows.length > 0 && <Podium rows={data.rows} />}
      <Places r={data} top={50} skip={open ? 0 : 3} onOpen={open} empty={last ? tr("O'tgan hafta hech kim o'ynamagan.") : undefined} />
      {!last && !data.locked && <p className="small mute">{data.me ? `${tr("Siz {place}-o'rindasiz, {n} ta o'quvchi ichida.", { place: data.me.place, n: data.total })} ` : ""}{tr("Reyting {n} kundan keyin, dushanba kuni yangilanadi.", { n: data.daysLeft })}</p>}</>}</Slide>
    {role === "student" && <button className="btn full" onClick={() => go({ name: "units" })}>{tr("Unit tanlab o'ynash")}</button>}
  </>;
}
