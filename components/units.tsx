"use client";
import { Archive, ArchiveRestore, Eye, EyeOff, Pencil, RotateCcw, Trash2, Trophy } from "lucide-react";
import { useState } from "react";
import { api } from "@/lib/client";
import { LEVELS, type Cefr } from "@/lib/levels";
import type { Unit } from "@/lib/words";
import { Confirm, HoldItem, LevelChips, Menu, Unsaved, useData, useKept, useRun, useShell, type Act } from "./ui";

export type UnitRow = Omit<Unit, "words"> & { count: number };

/** Unit ustidagi amallar: ro'yxatda bosib turilganda yoki uch nuqta bosilganda chiqadi */
export function UnitMenu({ u, reload, onClose }: { u: UnitRow; reload(): Promise<void>; onClose(): void }) {
  const { go, toast } = useShell();
  const [next, setNext] = useState<"delete" | "reset">();
  const ask = (x: typeof next) => () => { setNext(x); return false; };
  const act = (action: string, input: object, msg: string) => async () => { await api(action, { id: u.id, ...input }); await reload(); toast(msg); };
  if (next === "delete") return <Confirm title="Unitni o'chirasizmi?" action="O'chirish" onClose={onClose} onYes={act("unitDelete", {}, "Unit o'chirildi.")}
    text={`Unit o'quvchilarda va ro'yxatda ko'rinmay qoladi. ${u.own ? "Uni qaytarib bo'lmaydi." : "Ilova bilan kelgan unitni keyin Arxiv'dan qaytarish mumkin."}`} />;
  if (next === "reset") return <Confirm title="Asl holiga qaytarasizmi?" text="Siz kiritgan o'zgarishlar o'chadi." action="Qaytarish" onClose={onClose} onYes={act("unitReset", {}, "Unit asl holiga qaytdi.")} />;
  const acts: Act[] = [{ icon: Pencil, label: "Tahrirlash", sub: "Nomi va so'zlarini o'zgartirish", run: () => go({ name: "unit", id: u.id }) }];
  if (!u.archived) acts.push({ icon: Trophy, label: "O'yin natijalari", sub: "Shu unitda kim ko'p so'z topdi?", run: () => go({ name: "rating", unit: u.id, title: u.title }) },
    { icon: u.hidden ? Eye : EyeOff, label: u.hidden ? "O'quvchilarga ochish" : "O'quvchilardan berkitish", sub: u.hidden ? "So'zlar bo'limida yana ko'rinadi" : "Sizda qoladi, o'quvchilar ko'rmaydi",
      run: act("unitHide", { hide: !u.hidden }, u.hidden ? "Unit o'quvchilarga ochildi." : "Unit o'quvchilardan berkitildi.") });
  acts.push(u.archived ? { icon: ArchiveRestore, label: "Arxivdan chiqarish", run: act("unitArchive", { on: false }, "Unit ro'yxatga qaytdi.") }
    : { icon: Archive, label: "Arxivga olish", sub: "Ro'yxatdan olinadi, istalgan payt qaytarasiz", run: act("unitArchive", { on: true }, "Unit arxivga olindi.") });
  if (u.edited) acts.push({ icon: RotateCcw, label: "Asl holiga qaytarish", run: ask("reset") });
  acts.push({ icon: Trash2, label: "O'chirish", danger: true, run: ask("delete") });
  return <Menu title={u.title} acts={acts} onClose={onClose} />;
}

/** O'qituvchi: so'z unitlari ro'yxati */
export function UnitList() {
  const { go } = useShell();
  const [level, setLevel] = useKept<Cefr>("tests-level", "A1"), [menu, setMenu] = useState<UnitRow>();
  const { data, fallback, reload } = useData<UnitRow[]>("units");
  const list = data?.filter((u) => u.level === level && !u.archived);
  return <>
    <LevelChips value={level} onChange={setLevel} />
    <button className="btn full" onClick={() => go({ name: "unit", level })}>{level} uchun yangi unit</button>
    {!list ? fallback : list.length ? <div className="list">{list.map((u, i) => <HoldItem key={u.id} title={`${i + 1}-unit. ${u.title}`} sub={`${u.count} ta so'z`} onMenu={() => setMenu(u)}
      right={u.hidden ? <span className="tag">Berkitilgan</span> : u.own ? <span className="tag">O&apos;zingizniki</span> : u.edited ? <span className="tag">O&apos;zgartirilgan</span> : null} onClick={() => go({ name: "unit", id: u.id })} />)}</div> : <p className="card mute">Bu darajada hali unit yo&apos;q.</p>}
    {menu && <UnitMenu u={menu} reload={reload} onClose={() => setMenu(undefined)} />}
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
  const [was] = useState(() => (u?.words ?? []).map((w) => [w.word, w.uz, w.example].filter(Boolean).join(" - ")).join("\n")), [text, setText] = useState(was);
  const [ask, setAsk] = useState("");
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
    <Unsaved when={text !== was || title !== (u?.title ?? "") || level !== start} />
  </>;
}

/** Ilova ichidagi qisqa qo'llanma */
export function Guide() {
  const parts: [string, string[]][] = [
    ["So'z qo'shish", ["Testlar bo'limida So'zlar ni bosing va darajani tanlang.", "Yangi unit ni bosib, nom bering: masalan, Oila.", "Har qatorga bitta so'z yozing: apple - olma - I eat an apple.", "Saqlash ni bosing. So'zlar o'quvchilarda darhol chiqadi."]],
    ["Mashqni o'zgartirish, berkitish, o'chirish", ["Testlar bo'limida test yoki unitni bosib turing. Yonidagi uch nuqtani bossangiz ham bo'ladi.", "Tahrirlash: nomi, savollari, javoblari yoki so'zlari o'zgaradi. Tayyor mashqlar ham tahrirlanadi, xato qilsangiz, Asl holiga qaytarish bor.", "O'quvchilardan berkitish: sizda qoladi, o'quvchilar ko'rmaydi. Shu yerdan qayta ochasiz.", "Arxivga olish: ro'yxatdan olinadi va Arxiv bo'limida turadi.", "O'chirish: test va u bilan berilgan vazifalar o'chadi, topshirilgan ishlar natijasi saqlanadi."]],
    ["So'z o'yini va haftalik reyting", ["O'quvchi Mashqlar, So'zlar bo'limida unitni ochib, 60 soniyalik o'yinni o'ynaydi.", "Har unitdagi eng yaxshi natija haftalik ballga qo'shiladi.", "Reytingni Guruhlar bo'limida, bitta unit natijasini unit menyusida ko'rasiz.", "Har dushanba hisob noldan boshlanadi, bot o'tgan hafta g'oliblarini hammaga yozadi."]],
    ["Yangi test qo'shish", ["Testlar bo'limida Yangi test ni bosing.", "Usulni tanlang: AI tuzadi, o'z testingiz matnidan yoki qo'lda.", "Darajani tanlang va savollarni tekshiring.", "Tasdiqlash ni bosing. Shundan keyin o'quvchilar ko'radi."]],
    ["Listening testi", ["Yangi test, Qo'lda yozaman, Listening ni tanlang.", "Audio faylni yuklang (4 MB gacha).", "Savol qo'shish ni bosib, savol, variantlar va to'g'ri javobni yozing. Variantsiz savolda o'quvchi javobni o'zi yozadi.", "Tasdiqlash ni bosing. Keyin Uyga vazifa qilib berish mumkin.", "Faqat o'zingiz yozgan yoki ruxsatingiz bor audiodan foydalaning."]],
    ["Vazifaga izoh yozish", ["Testni oching va Uyga vazifa qilib berish ni bosing.", "Nimalar borligini tartib bilan qo'shing: so'z yodlash, gap tuzish, qoidani ko'chirish.", "O'quvchi ro'yxatni ilovada va bot xabarida ko'radi."]],
    ["Ko'pini birdan tozalash", ["Tozalash bo'limida keraksizlarini belgilab, birdan o'chiring.", "O'zingiz qo'shganlari o'chadi. Tayyor va o'quvchilar ishlagan mashqlar Arxivga tushadi.", "3 oydan eski topshirilgan ishlar o'zi o'chadi.", "O'quvchini chiqarish: Guruhlar, guruh, o'quvchi, eng pastda Guruhdan chiqarish."]],
    ["Bitta o'quvchiga vazifa", ["Guruhlar bo'limida guruhni, keyin o'quvchini oching.", "Alohida vazifa berish ni bosing va testni tanlang.", "Vazifa faqat shu o'quvchiga boradi."]],
    ["Ko'chirganini bilish", ["Har bir ish yonida belgi turadi: Shubha yo'q, Tekshiring yoki Shubhali.", "Ishni ochsangiz, sababi yozilgan: ilovadan chiqish, matn qo'yishga urinish, juda tez yozish.", "O'quvchi sahifasida AI xulosasi ni bosing, u hamma ishlarini ko'rib chiqadi.", "Belgi isbot emas. Shubha bo'lsa, matni haqida og'zaki savol bering."]],
  ];
  return <><h1>Qo&apos;llanma</h1>{parts.map(([t, steps]) => <section key={t} className="card stack"><h2>{t}</h2><ol style={{ margin: 0, paddingLeft: 22 }} className="stack">{steps.map((s) => <li key={s}>{s}</li>)}</ol></section>)}</>;
}
