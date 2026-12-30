import seed from "../content/words.json";
import { AppError, q } from "./db";
import { isLevel, type Cefr } from "./levels";

export interface Word { word: string; uz: string; example: string }
/** `n`: 12 haftalik dasturdagi raqami (haftasiga ikkitadan), qo'shimcha va o'qituvchi unitlarida null */
export interface Unit { id: string; level: Cefr; n: number | null; title: string; words: Word[]; own: boolean; edited: boolean; hidden: boolean; archived: boolean }

const MAX = 60;
const builtIn = new Set(seed.map((u) => u.id));
export const isBuiltIn = (id: string) => builtIn.has(id);

/** "word - tarjima - misol" qatorlarini o'qiydi. Ajratgich: chiziqcha, |, = yoki tab (Excel'dan nusxa). */
export function parseWords(text: unknown): Word[] {
  const lines = String(text ?? "").slice(0, 20000).split("\n").map((l) => l.trim()).filter(Boolean);
  if (!lines.length) throw new AppError("Kamida bitta so'z yozing.");
  if (lines.length > MAX) throw new AppError("Bitta unitda ko'pi bilan {n} ta so'z bo'ladi. Qolganini keyingi unitga yozing.", 400, { n: MAX });
  const words = new Map<string, Word>();
  lines.forEach((line, i) => {
    const [word, uz, ...rest] = line.replace(/^\d+[.)]\s*/, "").split(/\s+[-–—]\s+|\s*[|=\t]\s*/).map((x) => x.trim());
    if (!word || !uz) throw new AppError("{n}-qatorda tarjima yo'q: \"{line}\". Namuna: apple - olma", 400, { n: i + 1, line: line.slice(0, 40) });
    if (word.length > 60 || uz.length > 120) throw new AppError("{n}-qator juda uzun.", 400, { n: i + 1 });
    words.set(word.toLowerCase(), { word, uz, example: rest.join(" - ").slice(0, 300) });
  });
  return [...words.values()];
}

/** Tayyor unitlar va o'qituvchi qo'shganlari. Tayyor unit tahrirlansa, bazadagi nusxasi ishlatiladi. O'chirilgani chiqmaydi. */
export async function allUnits(): Promise<Unit[]> {
  const rows = await q<{ id: string; level: Cefr; title: string; words: Word[]; hidden: boolean; archived: boolean; deleted: boolean }>("select id,level,title,words,hidden,archived,deleted from units order by created_at, id");
  const saved = new Map(rows.map((r) => [r.id, r]));
  const key = (u: { level: string; title: string; words: Word[] }) => JSON.stringify([u.level, u.title, u.words.map((w) => [w.word, w.uz, w.example])]);
  return [
    ...seed.filter((u) => !saved.get(u.id)?.deleted).map((u): Unit => { const s = saved.get(u.id); return { ...(s ?? { ...u, level: u.level as Cefr, hidden: false, archived: false }), n: "n" in u ? u.n ?? null : null, own: false, edited: !!s && key(s) !== key(u) }; }),
    ...rows.filter((r) => !isBuiltIn(r.id)).map((r): Unit => ({ ...r, n: null, own: true, edited: false })),
  ];
}

/** O'quvchiga ko'rinadigan unitlar */
export const openUnits = async () => (await allUnits()).filter((u) => !u.hidden && !u.archived);

/** Berkitilgan, arxivdagi va o'chirilgan unit o'quvchiga ko'rinmaydi, yodlangan so'zlari saqlanadi */
export async function markUnit(id: string, field: "hidden" | "archived" | "deleted", on: boolean) {
  const u = seed.find((x) => x.id === id);
  if (u) await q("insert into units(id,level,title,words) values($1,$2,$3,$4) on conflict(id) do nothing", [id, u.level, u.title, JSON.stringify(u.words)]);
  await q(`update units set ${field}=$2 where id=$1`, [id, on]);
}

export async function saveUnit(id: string, level: unknown, title: unknown, text: unknown) {
  if (!isLevel(level)) throw new AppError("Darajani tanlang.");
  const t = typeof title === "string" ? title.trim().slice(0, 100) : "";
  if (!t) throw new AppError("Unit nomini yozing.");
  await q("insert into units(id,level,title,words) values($1,$2,$3,$4) on conflict(id) do update set level=$2,title=$3,words=$4", [id, level, t, JSON.stringify(parseWords(text))]);
}
