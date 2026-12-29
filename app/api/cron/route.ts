import { appUrl, fail, teacherIds } from "@/lib/auth";
import { fmtDate, html, notifyAll } from "@/lib/bot";
import { purgeOld } from "@/lib/clean";
import { q } from "@/lib/db";
import { say } from "@/lib/i18n";
import { announceWeek } from "@/lib/rating";

export const maxDuration = 60;
/** Har kuni Toshkent vaqti bilan soat 9 larda ishlaydi. Qayta chaqirilsa ham eslatma bir marta boradi. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) return new Response(null, { status: 401 });
  const hour = (new Date().getUTCHours() + 5) % 24;
  if (hour < 8 || hour > 21) return Response.json({ ok: true, skipped: true });
  try {
    const due = await q(`update assignments a set reminded=true from tests t where t.id=a.test_id and not reminded
      and due_at between now() and now()+interval '30 hours' returning a.id,a.group_id,a.user_id,a.due_at,t.title`);
    for (const a of due) {
      const ids = await q(`select u.id from users u where (u.id=$1 or u.id in (select user_id from members where group_id=$2))
        and not exists(select 1 from attempts where user_id=u.id and assignment_id=$3 and status<>'in_progress')`, [a.user_id, a.group_id, a.id]);
      await notifyAll(ids.map((r) => r.id), (lang) => html(lang, "⏰ <b>Eslatma</b>\n“{title}” vazifasini {due} gacha topshiring.", { title: say(lang, a.title), due: fmtDate(a.due_at, lang) }), appUrl(req));
    }
    await announceWeek(teacherIds(), appUrl(req));
    // Baza to'lib qolmasligi uchun tekshirilgan eski ovozlar o'chiriladi
    await q(`delete from recordings r using attempts a where a.id=r.attempt_id and a.status='graded' and r.created_at < now()-interval '60 days'`);
    return Response.json({ ok: true, purged: await purgeOld() });
  } catch (e) { return fail(e); }
}
