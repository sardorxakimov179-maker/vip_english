import { q } from "./db";

/** Topshirilgan ishlar shuncha vaqt saqlanadi */
export const KEEP = "3 months";
const OLD = "coalesce(submitted_at, last_beat)";

/** 3 oydan eski topshirilgan ishlar (javob, baho, ovoz) va muddati 3 oydan oldin tugagan vazifalarni o'chiradi. Har kuni cron chaqiradi. */
export async function purgeOld() {
  const works = await q(`delete from attempts where ${OLD} < now()-interval '${KEEP}' returning id`);
  const homework = await q(`delete from assignments a where due_at < now()-interval '${KEEP}'
    and not exists(select 1 from attempts x where x.assignment_id=a.id) returning id`);
  await q(`delete from scores where week < now()-interval '${KEEP}'`);
  // O'chirilgan testning natijalari ham tugagach, o'zi butunlay o'chadi
  await q("delete from tests t where status='deleted' and source<>'seed' and not exists(select 1 from attempts where test_id=t.id)");
  return { works: works.length, homework: homework.length };
}

/** Yaqin 7 kunda o'zi o'chadigan ishlar */
export async function soonPurged() {
  const [r] = await q(`select count(*)::int as works, count(*) filter (where status='submitted')::int as unchecked
    from attempts where ${OLD} < now()-interval '${KEEP}'+interval '7 days'`);
  return r as { works: number; unchecked: number };
}
