import seed from "../content/words.json";
import { AppError, q } from "./db";
import { isLevel, type Cefr } from "./levels";

export interface Word { word: string; uz: string; example: string }
export interface Unit { id: string; level: Cefr; title: string; words: Word[]; own: boolean; edited: boolean }

const MAX = 60;
const builtIn = new Set(seed.map((u) => u.id));
export const isBuiltIn = (id: string) => builtIn.has(id);

/** "word - tarjima - misol" qatorlarini o'qiydi. Ajratgich: chiziqcha, |, = yoki tab (Excel'dan nusxa). */
export function parseWords(text: unknown): Word[] {
  const lines = String(text ?? "").slice(0, 20000).split("\n").map((l) => l.trim()).filter(Boolean);
  if (!lines.length) throw new AppError("Kamida bitta so'z yozing.");
  if (lines.length > MAX) throw new AppError(`Bitta unitda ko'pi bilan ${MAX} ta so'z bo'ladi. Qolganini keyingi unitga yozing.`);
  const words = new Map<string, Word>();
  lines.forEach((line, i) => {
    const [word, uz, ...rest] = line.replace(/^\d+[.)]\s*/, "").split(/\s+[-–—]\s+|\s*[|=\t]\s*/).map((x) => x.trim());
    if (!word || !uz) throw new AppError(`${i + 1}-qatorda tarjima yo'q: "${line.slice(0, 40)}". Namuna: apple - olma`);
    if (word.length > 60 || uz.length > 120) throw new AppError(`${i + 1}-qator juda uzun.`);
    words.set(word.toLowerCase(), { word, uz, example: rest.join(" - ").slice(0, 300) });
  });
  return [...words.values()];
}

/** Tayyor unitlar va o'qituvchi qo'shganlari. Tayyor unit tahrirlansa, bazadagi nusxasi ishlatiladi. */
export async function allUnits(): Promise<Unit[]> {
  const rows = await q<{ id: string; level: Cefr; title: string; words: Word[] }>("select id,level,title,words from units order by created_at, id");
  const saved = new Map(rows.map((r) => [r.id, r]));
  return [
    ...seed.map((u): Unit => { const s = saved.get(u.id); return { ...(s ?? { ...u, level: u.level as Cefr }), own: false, edited: !!s }; }),
    ...rows.filter((r) => !isBuiltIn(r.id)).map((r): Unit => ({ ...r, own: true, edited: false })),
  ];
}

export async function saveUnit(id: string, level: unknown, title: unknown, text: unknown) {
  if (!isLevel(level)) throw new AppError("Darajani tanlang.");
  const t = typeof title === "string" ? title.trim().slice(0, 100) : "";
  if (!t) throw new AppError("Unit nomini yozing.");
  await q("insert into units(id,level,title,words) values($1,$2,$3,$4) on conflict(id) do update set level=$2,title=$3,words=$4", [id, level, t, JSON.stringify(parseWords(text))]);
}
