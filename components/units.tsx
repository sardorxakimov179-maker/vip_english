"use client";
import { Archive, ArchiveRestore, Eye, EyeOff, Pencil, RotateCcw, Trash2, Trophy } from "lucide-react";
import { useState, type ReactNode } from "react";
import { api, tr } from "@/lib/client";
import { LEVELS, type Cefr } from "@/lib/levels";
import type { Unit } from "@/lib/words";
import { Confirm, HoldItem, LevelChips, Menu, Slide, Unsaved, useData, useKept, useRun, useShell, type Act } from "./ui";

export type UnitRow = Omit<Unit, "words"> & { count: number };

/** Unit ustidagi amallar: ro'yxatda bosib turilganda yoki uch nuqta bosilganda chiqadi */
export function UnitMenu({ u, reload, onClose }: { u: UnitRow; reload(): Promise<void>; onClose(): void }) {
  const { go, toast } = useShell();
  const [next, setNext] = useState<"delete" | "reset">();
  const ask = (x: typeof next) => () => { setNext(x); return false; };
  const act = (action: string, input: object, msg: string) => async () => { await api(action, { id: u.id, ...input }); await reload(); toast(msg); };
  if (next === "delete") return <Confirm title={tr("Unitni o'chirasizmi?")} action={tr("O'chirish")} onClose={onClose} onYes={act("unitDelete", {}, tr("Unit o'chirildi."))}
    text={`${tr("Unit o'quvchilarda va ro'yxatda ko'rinmay qoladi.")} ${u.own ? tr("Uni qaytarib bo'lmaydi.") : tr("Ilova bilan kelgan unitni keyin Arxiv'dan qaytarish mumkin.")}`} />;
  if (next === "reset") return <Confirm title={tr("Asl holiga qaytarasizmi?")} text={tr("Siz kiritgan o'zgarishlar o'chadi.")} action={tr("Qaytarish")} onClose={onClose} onYes={act("unitReset", {}, tr("Unit asl holiga qaytdi."))} />;
  const acts: Act[] = [{ icon: Pencil, label: tr("Tahrirlash"), sub: tr("Nomi va so'zlarini o'zgartirish"), run: () => go({ name: "unit", id: u.id }) }];
  if (!u.archived) acts.push({ icon: Trophy, label: tr("O'yin natijalari"), sub: tr("Shu unitda kim ko'p so'z topdi?"), run: () => go({ name: "rating", unit: u.id, title: u.title }) },
    { icon: u.hidden ? Eye : EyeOff, label: u.hidden ? tr("O'quvchilarga ochish") : tr("O'quvchilardan berkitish"), sub: u.hidden ? tr("So'zlar bo'limida yana ko'rinadi") : tr("Sizda qoladi, o'quvchilar ko'rmaydi"),
      run: act("unitHide", { hide: !u.hidden }, u.hidden ? tr("Unit o'quvchilarga ochildi.") : tr("Unit o'quvchilardan berkitildi.")) });
  acts.push(u.archived ? { icon: ArchiveRestore, label: tr("Arxivdan chiqarish"), run: act("unitArchive", { on: false }, tr("Unit ro'yxatga qaytdi.")) }
    : { icon: Archive, label: tr("Arxivga olish"), sub: tr("Ro'yxatdan olinadi, istalgan payt qaytarasiz"), run: act("unitArchive", { on: true }, tr("Unit arxivga olindi.")) });
  if (u.edited) acts.push({ icon: RotateCcw, label: tr("Asl holiga qaytarish"), run: ask("reset") });
  acts.push({ icon: Trash2, label: tr("O'chirish"), danger: true, run: ask("delete") });
  return <Menu title={tr(u.title)} acts={acts} onClose={onClose} />;
}

/** Unitlar tartibi: o'qituvchiniki, dasturdagilari hafta bo'yicha, keyin qo'shimchalari */
export function UnitGroups<T extends Pick<Unit, "id" | "title" | "n" | "own">>({ list, row }: { list: T[]; row(u: T, title: string, week: string): ReactNode }) {
  const own = list.filter((u) => u.own), plan = list.filter((u) => u.n), extra = list.filter((u) => !u.own && !u.n);
  return <>
    {own.length > 0 && <div className="list">{own.map((u) => row(u, tr(u.title), ""))}</div>}
    {plan.length > 0 && <section className="stack"><h2>{tr("12 haftalik dastur")}</h2><div className="list">{plan.map((u) => row(u, tr("{n}-unit. {title}", { n: u.n!, title: tr(u.title) }), `${tr("{n}-hafta", { n: Math.ceil(u.n! / 2) })}, `))}</div></section>}
    {extra.length > 0 && <section className="stack"><div className="tight"><h2>{tr("Qo'shimcha so'zlar")}</h2><p className="small mute">{tr("Dasturdan tashqari, istagan payt o'rganiladi.")}</p></div><div className="list">{extra.map((u) => row(u, tr(u.title), ""))}</div></section>}
  </>;
}

/** O'qituvchi: so'z unitlari ro'yxati */
export function UnitList() {
  const { go } = useShell();
  const [level, setLevel] = useKept<Cefr>("tests-level", "A1"), [menu, setMenu] = useState<UnitRow>();
  const { data, fallback, reload } = useData<UnitRow[]>("units", {}, true);
  const list = data?.filter((u) => u.level === level && !u.archived);
  return <>
    <LevelChips value={level} onChange={setLevel} />
    <button className="btn full" onClick={() => go({ name: "unit", level })}>{tr("{level} uchun yangi unit", { level })}</button>
    <Slide at={LEVELS.indexOf(level)}>{!list ? fallback : list.length ? <UnitGroups list={list} row={(u, title, week) => <HoldItem key={u.id} title={title} sub={week + tr("{n} ta so'z", { n: u.count })} onMenu={() => setMenu(u)}
      right={u.hidden ? <span className="tag">{tr("Berkitilgan")}</span> : u.own ? <span className="tag">{tr("O'zingizniki")}</span> : u.edited ? <span className="tag">{tr("O'zgartirilgan")}</span> : null} onClick={() => go({ name: "unit", id: u.id })} />} /> : <p className="card mute">{tr("Bu darajada hali unit yo'q.")}</p>}</Slide>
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
  const home = useData("home", {}, true);
  const [level, setLevel] = useState<Cefr>(start), [title, setTitle] = useState(u?.title ?? "");
  const [was] = useState(() => (u?.words ?? []).map((w) => [w.word, w.uz, w.example].filter(Boolean).join(" - ")).join("\n")), [text, setText] = useState(was);
  const [ask, setAsk] = useState("");
  const [busy, run] = useRun(), [ai, runAi] = useRun();
  const count = text.split("\n").filter((l) => l.trim()).length;
  const ready = home.data?.ai.ready;
  return <>
    <div className="tight"><h1>{u ? tr(u.title) : tr("Yangi unit")}</h1><p className="mute">{u ? tr("O'zgarish o'quvchilarda darhol ko'rinadi.") : tr("Saqlansa, o'quvchilarning So'zlar bo'limida chiqadi.")}</p></div>
    <section className="card stack">
      <div className="tight"><h2>{tr("AI yordami")}</h2><p className="small mute">{tr("Kitobingizdagi inglizcha so'zlarni yozing, AI tarjima va misol qo'shadi. Yoki mavzu yozing, AI 20 ta so'z tanlaydi.")}</p></div>
      <textarea aria-label={tr("So'zlar yoki mavzu")} rows={3} value={ask} onChange={(e) => setAsk(e.target.value)} placeholder={tr("Masalan: afraid, agree, angry. Yoki: aeroportda")} />
      {home.data && !ready && <p className="small mute">{tr("AI hali ulanmagan. So'zlarni pastda o'zingiz yozing.")}</p>}
      <button className="btn soft full" disabled={ai || !ready || !ask.trim()} onClick={() => runAi(async () => { const r = await api<{ text: string }>("aiWords", { text: ask, level }); setText((t) => [t.trim(), r.text].filter(Boolean).join("\n")); setAsk(""); toast(tr("Qo'shildi. Tarjimalarni tekshirib, saqlang.")); })}>{ai ? tr("AI tayyorlamoqda…") : tr("AI bilan to'ldirish")}</button>
    </section>
    <form className="stack" style={{ gap: 18 }} onSubmit={(e) => { e.preventDefault(); void run(async () => { await api("unitSave", { id: u?.id, level, title, text }); toast(tr("Unit saqlandi.")); back(); }); }}>
      <div className="row"><label className="field grow">{tr("Unit nomi")}<input required maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={tr("Masalan: Oila")} /></label>
        <label className="field" style={{ width: 104 }}>{tr("Daraja")}<select value={level} onChange={(e) => setLevel(e.target.value as Cefr)}>{LEVELS.map((l) => <option key={l}>{l}</option>)}</select></label></div>
      <label className="field">{tr("So'zlar ({n} ta)", { n: count })}<textarea required rows={14} value={text} onChange={(e) => setText(e.target.value)} placeholder={tr("apple - olma - I eat an apple.\nbook - kitob")} />
        <small>{tr("Har qatorga bitta so'z: so'z - tarjima - misol. Misol bo'lmasa ham bo'ladi. Bitta unitda 20 ta so'z qulay.")}</small></label>
      <button className="btn full" disabled={busy}>{tr("Saqlash")}</button>
    </form>
    <Unsaved when={text !== was || title !== (u?.title ?? "") || level !== start} />
  </>;
}

/** Ilova ichidagi qisqa qo'llanma */
export function Guide() {
  const parts: [string, string[]][] = [
    [tr("12 haftalik dastur"), [tr("O'quvchi darajasini tanlaydi va Mashqlar bo'limida haftama-hafta o'zi ishlaydi. Har darajada 12 hafta bor."), tr("Har haftada 40 ta yangi so'z, grammatika, Vocabulary, Reading, Listening, Speaking, Writing va haftalik test bor."), tr("Haftadagi hamma ish bajarilsa, keyingi hafta ochiladi. Writing va Speaking tekshirishga sizga keladi."), tr("Daraja imtihonidan o'tgan o'quvchi keyingi darajaga chiqadi, bot sizga xabar beradi."), tr("Qayerga kelganini guruhdagi o'quvchi sahifasida ko'rasiz. Darajasini u yerda o'zingiz ham o'zgartirasiz.")]],
    [tr("Grammatika darslari va video"), [tr("Grammatika mashqidan oldin qisqa dars ochiladi: formula, misollar, gap tuzish, tinglab takrorlash va gapirish."), tr("Testlar bo'limida grammatika mavzusini oching: darsni o'zingiz ham ko'rib chiqasiz."), tr("Dars matnini o'zgartirish: Darsni tahrirlash ni bosing. Formula, misol, xato va gaplar oddiy maydonlarda turadi. Asl holiga qaytarish ham bor."), tr("Yangi gap yozsangiz, saqlagandan keyin mikrofonni bosib, uni o'z ovozingiz bilan o'qib qo'ying."), tr("Videoni almashtirish: YouTube'da Ulashish orqali havolasini nusxalab, shu yerga qo'ying."), tr("Hamma formulalar bitta joyda: o'quvchida Mashqlar bo'limi, Formulalar.")]],
    [tr("So'z qo'shish"), [tr("Testlar bo'limida So'zlar ni bosing va darajani tanlang."), tr("Yangi unit ni bosib, nom bering: masalan, Oila."), tr("Har qatorga bitta so'z yozing: apple - olma - I eat an apple."), tr("Saqlash ni bosing. So'zlar o'quvchilarda darhol chiqadi.")]],
    [tr("Mashqni o'zgartirish, berkitish, o'chirish"), [tr("Testlar bo'limida test yoki unitni bosib turing. Yonidagi uch nuqtani bossangiz ham bo'ladi."), tr("Tahrirlash: nomi, savollari, javoblari yoki so'zlari o'zgaradi. Tayyor mashqlar ham tahrirlanadi, xato qilsangiz, Asl holiga qaytarish bor."), tr("O'quvchilardan berkitish: sizda qoladi, o'quvchilar ko'rmaydi. Shu yerdan qayta ochasiz."), tr("Arxivga olish: ro'yxatdan olinadi va Arxiv bo'limida turadi."), tr("O'chirish: test va u bilan berilgan vazifalar o'chadi, topshirilgan ishlar natijasi saqlanadi.")]],
    [tr("So'z o'yini va haftalik reyting"), [tr("O'quvchi Mashqlar, So'zlar bo'limida unitni ochib, 60 soniyalik o'yinni o'ynaydi."), tr("Har unitdagi eng yaxshi natija haftalik ballga qo'shiladi."), tr("Reytingni Guruhlar bo'limida, bitta unit natijasini unit menyusida ko'rasiz."), tr("Har dushanba hisob noldan boshlanadi, bot o'tgan hafta g'oliblarini hammaga yozadi.")]],
    [tr("Yangi test qo'shish"), [tr("Testlar bo'limida Yangi test ni bosing."), tr("Usulni tanlang: AI tuzadi, o'z testingiz matnidan yoki qo'lda."), tr("Darajani tanlang va savollarni tekshiring."), tr("Tasdiqlash ni bosing. Shundan keyin o'quvchilar ko'radi.")]],
    [tr("Listening testi"), [tr("Yangi test, Qo'lda yozaman, Listening ni tanlang."), tr("Audio faylni yuklang (4 MB gacha)."), tr("Savol qo'shish ni bosib, savol, variantlar va to'g'ri javobni yozing. Variantsiz savolda o'quvchi javobni o'zi yozadi."), tr("Tasdiqlash ni bosing. Keyin Uyga vazifa qilib berish mumkin."), tr("Faqat o'zingiz yozgan yoki ruxsatingiz bor audiodan foydalaning.")]],
    [tr("Vazifaga izoh yozish"), [tr("Testni oching va Uyga vazifa qilib berish ni bosing."), tr("Nimalar borligini tartib bilan qo'shing: so'z yodlash, gap tuzish, qoidani ko'chirish."), tr("O'quvchi ro'yxatni ilovada va bot xabarida ko'radi.")]],
    [tr("Mashqda darhol tekshirish"), [tr("Savolli mashqda o'quvchi javobni belgilab, Tekshirish ni bosadi va to'g'riligini darhol biladi."), tr("Tekshirilgan javob o'zgarmaydi, to'g'ri javob esa topshirgandan keyin chiqadi."), tr("Uyga vazifa, haftalik test va imtihonda bu tugma yo'q: natija faqat topshirgandan keyin ko'rinadi.")]],
    [tr("Ko'pini birdan tozalash"), [tr("Tozalash bo'limida keraksizlarini belgilab, birdan o'chiring."), tr("O'zingiz qo'shganlari o'chadi. Tayyor va o'quvchilar ishlagan mashqlar Arxivga tushadi."), tr("3 oydan eski topshirilgan ishlar o'zi o'chadi."), tr("O'quvchini chiqarish: Guruhlar, guruh, o'quvchi, eng pastda Guruhdan chiqarish.")]],
    [tr("Bitta o'quvchiga vazifa"), [tr("Guruhlar bo'limida guruhni, keyin o'quvchini oching."), tr("Alohida vazifa berish ni bosing va testni tanlang."), tr("Vazifa faqat shu o'quvchiga boradi.")]],
    [tr("Til va ko'rinish"), [tr("Profil bo'limidagi Sozlamalar'da o'zbekcha yoki inglizcha tilni tanlang. Bot xabarlari ham shu tilda keladi."), tr("Ko'rinish: Yorug', Tungi yoki Avto. Bosh sahifadagi quyosh yoki oy belgisi bilan ham almashadi."), tr("Har bir o'quvchi o'ziga yoqqanini o'zi tanlaydi.")]],
    [tr("Ko'chirganini bilish"), [tr("Har bir ish yonida belgi turadi: Shubha yo'q, Tekshiring yoki Shubhali."), tr("Ishni ochsangiz, sababi yozilgan: ilovadan chiqish, matn qo'yishga urinish, juda tez yozish."), tr("O'quvchi sahifasida AI xulosasi ni bosing, u hamma ishlarini ko'rib chiqadi."), tr("Belgi isbot emas. Shubha bo'lsa, matni haqida og'zaki savol bering.")]],
  ];
  return <><h1>{tr("Qo'llanma")}</h1>{parts.map(([t, steps]) => <section key={t} className="card stack"><h2>{t}</h2><ol style={{ margin: 0, paddingLeft: 22 }} className="stack">{steps.map((s) => <li key={s}>{s}</li>)}</ol></section>)}</>;
}
