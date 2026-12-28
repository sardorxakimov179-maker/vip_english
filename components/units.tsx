"use client";
import { useState } from "react";
import { api } from "@/lib/client";
import { LEVELS, type Cefr } from "@/lib/levels";
import type { Unit } from "@/lib/words";
import { Confirm, Item, LevelChips, useData, useRun, useShell } from "./ui";

/** O'qituvchi: so'z unitlari ro'yxati */
export function UnitList() {
  const { go } = useShell();
  const [level, setLevel] = useState<Cefr>("A1");
  const { data, fallback } = useData<(Omit<Unit, "words"> & { count: number })[]>("units");
  const list = data?.filter((u) => u.level === level);
  return <>
    <LevelChips value={level} onChange={setLevel} />
    <button className="btn full" onClick={() => go({ name: "unit", level })}>{level} uchun yangi unit</button>
    {!list ? fallback : list.length ? <div className="list">{list.map((u, i) => <Item key={u.id} title={`${i + 1}-unit. ${u.title}`} sub={`${u.count} ta so'z`}
      right={u.hidden ? <span className="tag">Yashirilgan</span> : u.own ? <span className="tag">O&apos;zingizniki</span> : u.edited ? <span className="tag">O&apos;zgartirilgan</span> : null} onClick={() => go({ name: "unit", id: u.id })} />)}</div> : <p className="card mute">Bu darajada hali unit yo&apos;q.</p>}
  </>;
}

export function UnitPage({ id, level }: { id?: string; level?: Cefr }) {
  return id ? <Load id={id} /> : <UnitForm level={level ?? "A1"} />;
}
function Load({ id }: { id: string }) {
  const { data, fallback } = useData<Unit>("unit", { id });
  return data ? <UnitForm u={data} level={data.level} /> : fallback;
}

function UnitForm({ u, level: start }: { u?: Unit; level: Cefr }) {
  const { back, toast } = useShell();
  const home = useData("home");
  const [level, setLevel] = useState<Cefr>(start), [title, setTitle] = useState(u?.title ?? "");
  const [text, setText] = useState(() => (u?.words ?? []).map((w) => [w.word, w.uz, w.example].filter(Boolean).join(" - ")).join("\n"));
  const [ask, setAsk] = useState(""), [del, setDel] = useState(false);
  const [busy, run] = useRun(), [ai, runAi] = useRun();
  const count = text.split("\n").filter((l) => l.trim()).length;
  const ready = home.data?.ai.ready;
  return <>
    <div className="tight"><h1>{u ? u.title : "Yangi unit"}</h1><p className="mute">{u ? "O'zgarish o'quvchilarda darhol ko'rinadi." : "Saqlansa, o'quvchilarning So'zlar bo'limida chiqadi."}</p></div>
    <section className="card stack">
      <div className="tight"><h2>AI yordami</h2><p className="small mute">Kitobingizdagi inglizcha so&apos;zlarni yozing, AI tarjima va misol qo&apos;shadi. Yoki mavzu yozing, AI 20 ta so&apos;z tanlaydi.</p></div>
      <textarea aria-label="So'zlar yoki mavzu" rows={3} value={ask} onChange={(e) => setAsk(e.target.value)} placeholder="Masalan: afraid, agree, angry. Yoki: aeroportda" />
      {home.data && !ready && <p className="small mute">AI hali ulanmagan. So&apos;zlarni pastda o&apos;zingiz yozing.</p>}
      <button className="btn soft full" disabled={ai || !ready || !ask.trim()} onClick={() => runAi(async () => { const r = await api<{ text: string }>("aiWords", { text: ask, level }); setText((t) => [t.trim(), r.text].filter(Boolean).join("\n")); setAsk(""); toast("Qo'shildi. Tarjimalarni tekshirib, saqlang."); })}>{ai ? "AI tayyorlamoqda…" : "AI bilan to'ldirish"}</button>
    </section>
    <form className="stack" style={{ gap: 18 }} onSubmit={(e) => { e.preventDefault(); void run(async () => { await api("unitSave", { id: u?.id, level, title, text }); toast("Unit saqlandi."); back(); }); }}>
      <div className="row"><label className="field grow">Unit nomi<input required maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Masalan: Oila" /></label>
        <label className="field" style={{ width: 104 }}>Daraja<select value={level} onChange={(e) => setLevel(e.target.value as Cefr)}>{LEVELS.map((l) => <option key={l}>{l}</option>)}</select></label></div>
      <label className="field">So&apos;zlar ({count} ta)<textarea required rows={14} value={text} onChange={(e) => setText(e.target.value)} placeholder={"apple - olma - I eat an apple.\nbook - kitob"} />
        <small>Har qatorga bitta so&apos;z: so&apos;z - tarjima - misol. Misol bo&apos;lmasa ham bo&apos;ladi. Bitta unitda 20 ta so&apos;z qulay.</small></label>
      <button className="btn full" disabled={busy}>Saqlash</button>
    </form>
    {u && <button className="btn plain full" disabled={busy} onClick={() => run(async () => { await api("unitHide", { id: u.id, hide: !u.hidden }); toast(u.hidden ? "Unit o'quvchilarga ochildi." : "Unit o'quvchilardan yashirildi."); back(); })}>{u.hidden ? "O'quvchilarga ochish" : "O'quvchilardan yashirish"}</button>}
    {u && (u.own || u.edited) && <button className="btn danger full" onClick={() => setDel(true)}>{u.own ? "Unitni o'chirish" : "Asl holiga qaytarish"}</button>}
    {u && del && <Confirm title={u.own ? "Unitni o'chirasizmi?" : "Asl holiga qaytarasizmi?"} text={u.own ? "Bu unit so'zlari o'quvchilarda ko'rinmay qoladi." : "Siz kiritgan o'zgarishlar o'chadi."} action={u.own ? "O'chirish" : "Qaytarish"} onClose={() => setDel(false)}
      onYes={async () => { await api("unitDelete", { id: u.id }); toast("Bajarildi."); back(); }} />}
  </>;
}

/** Ilova ichidagi qisqa qo'llanma */
export function Guide() {
  const parts: [string, string[]][] = [
    ["So'z qo'shish", ["Testlar bo'limida So'zlar ni bosing va darajani tanlang.", "Yangi unit ni bosib, nom bering: masalan, Oila.", "Har qatorga bitta so'z yozing: apple - olma - I eat an apple.", "Saqlash ni bosing. So'zlar o'quvchilarda darhol chiqadi."]],
    ["Tayyor unitni o'zgartirish", ["Unitni oching, kerakli qatorni tuzating yoki o'chiring.", "Saqlang. Xato qilsangiz, Asl holiga qaytarish tugmasi bor."]],
    ["Yangi test qo'shish", ["Testlar bo'limida Yangi test ni bosing.", "Usulni tanlang: AI tuzadi, o'z testingiz matnidan yoki qo'lda.", "Darajani tanlang va savollarni tekshiring.", "Tasdiqlash ni bosing. Shundan keyin o'quvchilar ko'radi."]],
    ["Listening testi", ["Yangi test, Qo'lda yozaman, Listening ni tanlang.", "Audio faylni yuklang (4 MB gacha).", "Savol qo'shish ni bosib, savol, variantlar va to'g'ri javobni yozing. Variantsiz savolda o'quvchi javobni o'zi yozadi.", "Tasdiqlash ni bosing. Keyin Uyga vazifa qilib berish mumkin.", "Faqat o'zingiz yozgan yoki ruxsatingiz bor audiodan foydalaning."]],
    ["Tayyor testni yangilash", ["Testni oching va Nusxa olib o'zgartirish ni bosing.", "Nusxani tuzatib, tasdiqlang.", "Eskisi kerak bo'lmasa, uni oching va O'quvchilardan yashirish ni bosing."]],
    ["Vazifaga izoh yozish", ["Testni oching va Uyga vazifa qilib berish ni bosing.", "Nimalar borligini tartib bilan qo'shing: so'z yodlash, gap tuzish, qoidani ko'chirish.", "O'quvchi ro'yxatni ilovada va bot xabarida ko'radi."]],
    ["O'chirish va yashirish", ["Eng osoni: Tozalash bo'limida keraksizlarini belgilab, birdan o'chiring.", "3 oydan eski topshirilgan ishlar o'zi o'chadi.", "O'zingiz qo'shgan test yoki unitni oching va o'chirish tugmasini bosing.", "O'quvchilar ishlagan test o'chmaydi, chunki natijalar yo'qoladi. Uni O'quvchilardan yashirish mumkin.", "Tayyor test va unitlar ham yashiriladi. Istalgan payt qayta ochasiz.", "O'quvchini chiqarish: Guruhlar, guruh, o'quvchi, eng pastda Guruhdan chiqarish."]],
    ["Ko'chirganini bilish", ["Har bir ish yonida belgi turadi: Shubha yo'q, Tekshiring yoki Shubhali.", "Ishni ochsangiz, sababi yozilgan: ilovadan chiqish, matn qo'yishga urinish, juda tez yozish.", "O'quvchi sahifasida AI xulosasi ni bosing, u hamma ishlarini ko'rib chiqadi.", "Belgi isbot emas. Shubha bo'lsa, matni haqida og'zaki savol bering."]],
  ];
  return <><h1>Qo&apos;llanma</h1>{parts.map(([t, steps]) => <section key={t} className="card stack"><h2>{t}</h2><ol style={{ margin: 0, paddingLeft: 22 }} className="stack">{steps.map((s) => <li key={s}>{s}</li>)}</ol></section>)}</>;
}
