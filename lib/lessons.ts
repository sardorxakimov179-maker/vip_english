import data from "../content/lessons.json";
import { q } from "./db";
import { sayId, spoken, type LessonText } from "./lesson";

/** Grammatika mavzularining qisqa darslari, test ID'si bo'yicha */
export const LESSONS = data as unknown as Record<string, LessonText>;
/** O'qituvchi o'zgartirgani bo'lsa o'sha, bo'lmasa tayyori */
export const lessonOf = (t: { id: string; lesson: LessonText | null }) => t.lesson ?? LESSONS[t.id] ?? null;

/** Tayyor ovozi bor gaplar: public/audio/say */
const READY = new Set(Object.values(LESSONS).flatMap((l) => spoken(l).map(sayId)));
/** Tayyor ovozi yo'q gaplar: o'qituvchi ovoz yozgan bo'lsa true, yozmagan bo'lsa false */
export async function voices(all: LessonText[]): Promise<Record<string, boolean>> {
  const ids = [...new Set(all.flatMap((l) => spoken(l).map(sayId)))].filter((x) => !READY.has(x));
  if (!ids.length) return {};
  const got = new Set((await q("select id from voices where id=any($1)", [ids])).map((r) => r.id));
  return Object.fromEntries(ids.map((x) => [x, got.has(x)]));
}
/** Hech bir darsda qolmagan gaplarning ovozi o'chadi */
export async function dropVoices() {
  const all = await q("select lesson from tests where lesson is not null");
  await q("delete from voices where id<>all($1)", [all.flatMap((r) => spoken(r.lesson).map(sayId))]);
}
