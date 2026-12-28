"use client";
import { useState } from "react";
import { SKILL, api, when } from "@/lib/client";
import type { Cefr } from "@/lib/levels";
import type { Skill } from "@/lib/types";
import { Confirm, LevelChips, useData, useKept, useShell } from "./ui";

type Kind = "homework" | "units" | "tests";
interface Data {
  soon: { works: number; unchecked: number };
  homework: { id: number; title: string; target: string; due_at: string; done: number; total: number }[];
  units: { id: string; title: string; level: Cefr; own: boolean; count: number }[];
  tests: { id: string; title: string; cefr: Cefr; skill: Skill; source: string }[];
}
const TEXT: Record<Kind, string> = {
  homework: "Vazifalar o'quvchilardan ham yo'qoladi. Topshirilgan ishlar natijasi 3 oygacha saqlanadi, boshlanib topshirilmaganlari o'chadi.",
  units: "O'zingiz qo'shgan unitlar butunlay o'chadi. Ilova bilan kelgan unitlar arxivga tushadi, ularni Testlar bo'limidagi Arxiv'dan qaytarish mumkin.",
  tests: "O'zingiz qo'shgan testlar va ular bilan berilgan vazifalar butunlay o'chadi. Ilova bilan kelgan va o'quvchilar ishlagan testlar arxivga tushadi, ularni Testlar bo'limidagi Arxiv'dan qaytarish mumkin.",
};

/** O'qituvchi: eski vazifa, unit va testlarni bir yo'la o'chirish */
export function Clean() {
  const { go, tab, toast } = useShell();
  const { data, fallback, reload } = useData<Data>("cleanList");
  const [kind, setKind] = useKept<Kind>("clean-kind", "homework"), [level, setLevel] = useKept<Cefr>("clean-level", "A1");
  const [picked, setPicked] = useState<(string | number)[]>([]), [ask, setAsk] = useState(false);
  if (!data) return fallback;
  const rows = kind === "homework" ? data.homework.map((h) => ({ id: h.id as string | number, title: h.title, sub: `${h.target}, ${when(h.due_at)}`, tag: `${h.done}/${h.total}`, old: new Date(h.due_at) < new Date() }))
    : kind === "units" ? data.units.filter((u) => u.level === level).map((u) => ({ id: u.id as string | number, title: u.title, sub: `${u.count} ta so'z`, tag: u.own ? "O'zingizniki" : "", old: false }))
      : data.tests.filter((t) => t.cefr === level).map((t) => ({ id: t.id as string | number, title: t.title, sub: SKILL[t.skill], tag: t.source === "seed" ? "" : "O'zingizniki", old: false }));
  const old = rows.filter((r) => r.old).map((r) => r.id);
  const pick = (k: Kind) => { setKind(k); setPicked([]); };
  return <>
    <div className="tight"><h1>Tozalash</h1><p className="mute">Eskisini belgilab o&apos;chiring, o&apos;rniga yangisini qo&apos;shing.</p></div>
    <div className="seg" role="group" aria-label="Nimani tozalash">{([["homework", "Vazifalar"], ["units", "Unitlar"], ["tests", "Testlar"]] as const).map(([k, l]) => <button key={k} aria-pressed={kind === k} onClick={() => pick(k)}>{l}</button>)}</div>
    {kind !== "homework" && <LevelChips value={level} onChange={(l) => { setLevel(l); setPicked([]); }} />}
    <button className="btn soft full" onClick={() => (kind === "homework" ? tab("tests") : go(kind === "units" ? { name: "unit", level } : { name: "newTest" }))}>{kind === "homework" ? "Yangi vazifa berish" : kind === "units" ? "Yangi unit qo'shish" : "Yangi test qo'shish"}</button>
    {old.length > 0 && <button className="link" onClick={() => setPicked(old)}>Muddati tugaganlarni belgilash ({old.length} ta)</button>}
    {rows.length ? <div className="list">{rows.map((r) => <label key={r.id} className="item">
      <input type="checkbox" checked={picked.includes(r.id)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, r.id] : p.filter((x) => x !== r.id)))} />
      <span className="tight grow"><h3>{r.title}</h3><span className="small mute">{r.sub}</span></span>{r.tag && <span className="tag num">{r.tag}</span>}</label>)}</div>
      : <p className="card mute">Bu yerda o&apos;chiradigan narsa yo&apos;q.</p>}
    <button className="btn danger full" disabled={!picked.length} onClick={() => setAsk(true)}>{picked.length ? `Belgilanganlarni o'chirish (${picked.length} ta)` : "O'chirish uchun belgilang"}</button>
    <section className="card tight"><h2>Avtomatik tozalash</h2><p className="small mute">Topshirilganiga 3 oydan oshgan ishlar har kuni o&apos;zi o&apos;chadi: javoblar, baholar va ovozlar. Tekshirilmaganlari ham. O&apos;quvchilar, guruhlar, yodlangan so&apos;zlar va sarflangan vaqt saqlanadi.</p>
      {data.soon.works > 0 && <p className="note warn">Yaqin 7 kunda {data.soon.works} ta ish o&apos;chadi{data.soon.unchecked > 0 ? `, ulardan ${data.soon.unchecked} tasi hali tekshirilmagan` : ""}.</p>}</section>
    {ask && <Confirm title={`${picked.length} tasini o'chirasizmi?`} text={TEXT[kind]} action="O'chirish" onClose={() => setAsk(false)}
      onYes={async () => { const r = await api<{ deleted: number; archived: number }>("clean", { kind, ids: picked }); setPicked([]); await reload(); toast([r.deleted && `${r.deleted} ta o'chirildi.`, r.archived && `${r.archived} ta arxivga olindi.`].filter(Boolean).join(" ") || "Ro'yxat yangilandi."); }} />}
  </>;
}
