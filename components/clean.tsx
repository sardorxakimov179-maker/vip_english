"use client";
import { useState } from "react";
import { SKILL, api, tr, when } from "@/lib/client";
import { key } from "@/lib/i18n";
import { LEVELS, type Cefr } from "@/lib/levels";
import type { Skill } from "@/lib/types";
import { Confirm, LevelChips, Seg, Slide, useData, useKept, useShell } from "./ui";

type Kind = "homework" | "units" | "tests";
interface Data {
  soon: { works: number; unchecked: number };
  homework: { id: number; title: string; target: string; due_at: string; done: number; total: number }[];
  units: { id: string; title: string; level: Cefr; own: boolean; count: number }[];
  tests: { id: string; title: string; cefr: Cefr; skill: Skill; source: string }[];
}
const TEXT: Record<Kind, string> = {
  homework: key("Vazifalar o'quvchilardan ham yo'qoladi. Topshirilgan ishlar natijasi 3 oygacha saqlanadi, boshlanib topshirilmaganlari o'chadi."),
  units: key("O'zingiz qo'shgan unitlar butunlay o'chadi. Ilova bilan kelgan unitlar arxivga tushadi, ularni Testlar bo'limidagi Arxiv'dan qaytarish mumkin."),
  tests: key("O'zingiz qo'shgan testlar va ular bilan berilgan vazifalar butunlay o'chadi. Ilova bilan kelgan va o'quvchilar ishlagan testlar arxivga tushadi, ularni Testlar bo'limidagi Arxiv'dan qaytarish mumkin."),
};

/** O'qituvchi: eski vazifa, unit va testlarni bir yo'la o'chirish */
export function Clean() {
  const { go, tab, toast } = useShell();
  const { data, fallback, reload } = useData<Data>("cleanList", {}, true);
  const [kind, setKind] = useKept<Kind>("clean-kind", "homework"), [level, setLevel] = useKept<Cefr>("clean-level", "A1");
  const [picked, setPicked] = useState<(string | number)[]>([]), [ask, setAsk] = useState(false);
  if (!data) return fallback;
  const rows = kind === "homework" ? data.homework.map((h) => ({ id: h.id as string | number, title: tr(h.title), sub: `${h.target}, ${when(h.due_at)}`, tag: `${h.done}/${h.total}`, old: new Date(h.due_at) < new Date() }))
    : kind === "units" ? data.units.filter((u) => u.level === level).map((u) => ({ id: u.id as string | number, title: tr(u.title), sub: tr("{n} ta so'z", { n: u.count }), tag: u.own ? tr("O'zingizniki") : "", old: false }))
      : data.tests.filter((t) => t.cefr === level).map((t) => ({ id: t.id as string | number, title: tr(t.title), sub: SKILL[t.skill], tag: t.source === "seed" ? "" : tr("O'zingizniki"), old: false }));
  const old = rows.filter((r) => r.old).map((r) => r.id);
  const pick = (k: Kind) => { setKind(k); setPicked([]); };
  return <>
    <div className="tight"><h1>{tr("Tozalash")}</h1><p className="mute">{tr("Eskisini belgilab o'chiring, o'rniga yangisini qo'shing.")}</p></div>
    <Seg label={tr("Nimani tozalash")} value={kind} onChange={pick} options={[["homework", tr("Vazifalar")], ["units", tr("Unitlar")], ["tests", tr("Testlar")]]} />
    {kind !== "homework" && <LevelChips value={level} onChange={(l) => { setLevel(l); setPicked([]); }} />}
    <button className="btn soft full" onClick={() => (kind === "homework" ? tab("tests") : go(kind === "units" ? { name: "unit", level } : { name: "newTest" }))}>{kind === "homework" ? tr("Yangi vazifa berish") : kind === "units" ? tr("Yangi unit qo'shish") : tr("Yangi test qo'shish")}</button>
    {old.length > 0 && <button className="link" onClick={() => setPicked(old)}>{tr("Muddati tugaganlarni belgilash ({n} ta)", { n: old.length })}</button>}
    <Slide at={kind === "homework" ? 0 : (kind === "units" ? 10 : 20) + LEVELS.indexOf(level)}>{rows.length ? <div className="list">{rows.map((r) => <label key={r.id} className="item">
        <input type="checkbox" checked={picked.includes(r.id)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, r.id] : p.filter((x) => x !== r.id)))} />
        <span className="tight grow"><h3>{r.title}</h3><span className="small mute">{r.sub}</span></span>{r.tag && <span className="tag num">{r.tag}</span>}</label>)}</div>
        : <p className="card mute">{tr("Bu yerda o'chiradigan narsa yo'q.")}</p>}</Slide>
    <button className="btn danger full" disabled={!picked.length} onClick={() => setAsk(true)}>{picked.length ? tr("Belgilanganlarni o'chirish ({n} ta)", { n: picked.length }) : tr("O'chirish uchun belgilang")}</button>
    <section className="card tight"><h2>{tr("Avtomatik tozalash")}</h2><p className="small mute">{tr("Topshirilganiga 3 oydan oshgan ishlar har kuni o'zi o'chadi: javoblar, baholar va ovozlar. Tekshirilmaganlari ham. O'quvchilar, guruhlar, yodlangan so'zlar va sarflangan vaqt saqlanadi.")}</p>
      {data.soon.works > 0 && <p className="note warn">{tr(data.soon.unchecked > 0 ? "Yaqin 7 kunda {n} ta ish o'chadi, ulardan {unchecked} tasi hali tekshirilmagan." : "Yaqin 7 kunda {n} ta ish o'chadi.", { n: data.soon.works, unchecked: data.soon.unchecked })}</p>}</section>
    {ask && <Confirm title={tr("{n} tasini o'chirasizmi?", { n: picked.length })} text={tr(TEXT[kind])} action={tr("O'chirish")} onClose={() => setAsk(false)}
      onYes={async () => { const r = await api<{ deleted: number; archived: number }>("clean", { kind, ids: picked }); setPicked([]); await reload(); toast([r.deleted && tr("{n} ta o'chirildi.", { n: r.deleted }), r.archived && tr("{n} ta arxivga olindi.", { n: r.archived })].filter(Boolean).join(" ") || tr("Ro'yxat yangilandi.")); }} />}
  </>;
}
