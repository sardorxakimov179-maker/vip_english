import course from "../content/course.json";
import { EXAM_PASS, PASS, courseId } from "./course-id";
import { AppError, q } from "./db";
import { LEVELS, type Cefr } from "./levels";
import type { Skill, TestContent } from "./types";
import { openUnits } from "./words";

/** Haftadagi bitta ish: so'z uniti yoki test. `best` foizda, unitda esa boshlangan so'zlar ulushi. */
export interface Step { id: string; kind: Skill | "words"; title: string; minutes: number | null; best: number | null; done: boolean; status: string | null; band: number | null }
export interface Week { n: number; title: string; done: number; total: number; steps: Step[] }
export interface Exam { id: string; title: string; minutes: number; questions: number; best: number | null; passed: boolean; today: boolean; going: boolean }

// O'quvchilarga ochiq test
export const OPEN = "status='published' and not archived";
const above = (a: Cefr, b: Cefr) => LEVELS.indexOf(a) > LEVELS.indexOf(b);

/** O'quvchining bitta darajadagi yo'li. `current`: tugatilmagan birinchi hafta, hammasi tugagan bo'lsa oxirgisidan keyingi son. */
export async function courseOf(userId: string, level: Cefr) {
  const units = new Map((await openUnits()).map((u) => [u.id, u])), plan = course.weeks.filter((w) => w.level === level);
  const words = plan.flatMap((w) => w.units.flatMap((id) => units.get(id)?.words.map((x) => x.word) ?? []));
  const [tests, rows] = await Promise.all([
    q(`select t.id,t.title,t.skill,t.minutes,p.best,x.state,x.band,coalesce(x.day=(now() at time zone 'Asia/Tashkent')::date,false) as today from tests t
       left join progress p on p.user_id=$1 and p.test_id=t.id
       left join lateral (select status as state,band,(submitted_at at time zone 'Asia/Tashkent')::date as day from attempts where user_id=$1 and test_id=t.id order by (status='in_progress') desc, id desc limit 1) x on true
       where t.source='seed' and t.id like $2 and ${OPEN} order by t.sort`, [userId, `${level.toLowerCase()}-%`]),
    q<{ word: string }>("select word from words where user_id=$1 and word=any($2)", [userId, words])]);
  const seen = new Set(rows.map((r) => r.word));
  const weeks = plan.map((w): Week => {
    const steps: Step[] = [
      // Unitga keyin so'z qo'shilsa ham, tugatilgan hafta qayta yopilib qolmasin: 80 foizi yetarli
      ...w.units.flatMap((id) => { const u = units.get(id); if (!u?.words.length) return []; const best = Math.round((100 * u.words.filter((x) => seen.has(x.word)).length) / u.words.length); return [{ id, kind: "words" as const, title: u.title, minutes: null, best, done: best >= 80, status: null, band: null }]; }),
      ...tests.filter((t) => courseId(t.id)?.week === w.n).map((t) => ({ id: t.id, kind: t.skill as Skill, title: t.title, minutes: t.minutes, best: t.best, done: (t.best ?? 0) >= PASS, status: t.state, band: t.band }))];
    return { n: w.n, title: w.uz, steps, done: steps.filter((s) => s.done).length, total: steps.length };
  });
  const e = tests.find((t) => courseId(t.id)?.exam);
  const exam: Exam | null = e ? { id: e.id, title: e.title, minutes: e.minutes, questions: SIZE, best: e.best, passed: (e.best ?? 0) >= EXAM_PASS, today: e.today, going: e.state === "in_progress" } : null;
  const sum = (k: "done" | "total") => weeks.reduce((n, w) => n + w[k], 0);
  return { level, weeks, exam, current: weeks.find((w) => w.done < w.total)?.n ?? weeks.length + 1, done: sum("done"), total: sum("total") };
}
const SIZE = (course.tests.find((t) => "pick" in t) as { pick: number[] } | undefined)?.pick.reduce((a, b) => a + b, 0) ?? 0;

/** O'quvchi yetib kelgan eng yuqori daraja. Undan pastdagilar to'liq ochiq, shu darajada haftalar ketma-ket ochiladi. */
export async function topLevel(userId: string): Promise<Cefr> { return (await q("select coalesce(top,level,'A1') as top from users where id=$1", [userId]))[0]?.top ?? "A1"; }
export const lastOpen = (c: Awaited<ReturnType<typeof courseOf>>, top: Cefr) => (above(c.level, top) ? 0 : c.level === top ? c.current : c.weeks.length);

/** Dasturdagi test hali ochilmagan bo'lsa, sababini aytadi. Uyga vazifa qilib berilgan test uchun chaqirilmaydi. */
export async function mustBeOpen(userId: string, testId: string) {
  const c = courseId(testId);
  if (!c) return;
  const top = await topLevel(userId);
  if (above(c.level, top)) throw new AppError("{level} darajasi hali ochilmagan. Avval {from} imtihonidan o'ting.", 409, { level: c.level, from: top });
  const s = await courseOf(userId, c.level), last = lastOpen(s, top);
  if (c.exam && s.exam?.today) throw new AppError("Imtihon kuniga bir marta topshiriladi. Ertaga yana urinib ko'ring.", 409);
  if (c.week && c.week > last) throw new AppError("Bu hafta hali ochilmagan. Avval {n}-haftani tugating.", 409, { n: last });
}

/** Imtihonga har safar boshqa savollar tushadi: har bo'limdan `pick` da aytilgancha */
export function examOf({ pick, ...c }: TestContent): TestContent {
  if (!pick) return c;
  const all = c.questions ?? [], at = all.flatMap((x, i) => (x.section ? [i] : [])), questions: TestContent["questions"] = [];
  pick.forEach((k, i) => {
    const pool = all.slice(at[i], at[i + 1]), from = questions.length + 1;
    for (let j = pool.length - 1; j > 0; j--) { const r = Math.floor(Math.random() * (j + 1)); [pool[j], pool[r]] = [pool[r], pool[j]]; }
    const part = pool.slice(0, k), text = all[at[i]].section!.replace(/^.*?\. /, "");
    part.forEach(({ section: _, ...x }, j) => questions.push(j ? x : { section: `${from}–${from + part.length - 1}-savollar. ${text}`, ...x }));
  });
  return { ...c, questions };
}

export const nextLevel = (l: Cefr): Cefr | null => LEVELS[LEVELS.indexOf(l) + 1] ?? null;
