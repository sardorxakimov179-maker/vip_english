import type { Me } from "./auth";
import { html, notifyAll } from "./bot";
import { q } from "./db";
import type { Lang } from "./i18n";

/** Hafta dushanbadan boshlanadi, Toshkent vaqti bilan */
export const WEEK = "date_trunc('week', now() at time zone 'Asia/Tashkent')::date";
const TOP = 50;
interface Row { id: string; name: string; score: number; units: number; place: number }

/** Begona ko'zlardan ehtiyot: o'quvchilarga familiyaning faqat bosh harfi ko'rinadi */
export const shortName = (name: string) => {
  const [first, last] = name.trim().split(/\s+/);
  return last ? `${first} ${[...last][0]}.` : first;
};

/** Haftalik reyting: har unitdagi eng yaxshi natijalar yig'indisi, `unit` berilsa faqat shu unit. Guruhdagi o'quvchilar qatnashadi, teng ballda oldin yig'gani yuqorida. */
export const ranking = (last: boolean, unit?: string) =>
  q<Row>(`select u.id, u.name, s.score, s.units, row_number() over (order by s.score desc, s.at)::int as place
    from (select user_id, sum(best)::int as score, count(*)::int as units, max(at) as at from scores
      where week=${WEEK}-$1::int and best>0 and ($2::text is null or unit_id=$2) group by user_id) s
    join users u on u.id=s.user_id where exists(select 1 from members m where m.user_id=u.id) order by place`, [last ? 7 : 0, unit ?? null]);

/** Ekranga chiqadigan reyting. Ismlar faqat o'qituvchi va guruhga qo'shilgan o'quvchilarga ko'rinadi. */
export async function board(me: Me, last: boolean, unit?: string) {
  const teacher = me.role === "teacher";
  if (!teacher && !(await q("select 1 from members where user_id=$1 limit 1", [me.id])).length) return { locked: true, rows: [], me: null, total: 0, daysLeft: 0 };
  const rows = await ranking(last, unit), mine = rows.find((r) => r.id === me.id);
  const view = (r: Row) => ({ place: r.place, name: teacher ? r.name : shortName(r.name), score: r.score, units: r.units, me: r.id === me.id, ...(teacher ? { id: r.id } : {}) });
  const day = new Date(Date.now() + 5 * 36e5).getUTCDay();
  return { locked: false, rows: rows.slice(0, TOP).map(view), me: mine ? view(mine) : null, total: rows.length, daysLeft: (8 - day) % 7 || 7 };
}

/** Yangi hafta boshlangach, o'tgan hafta g'oliblarini qatnashganlarga va o'qituvchiga bir marta yuboradi */
export async function announceWeek(teachers: string[], url: string) {
  const [fresh] = await q(`insert into meta select 'rating_sent', ${WEEK}::text on conflict(key) do update set value=excluded.value where meta.value<>excluded.value returning key`);
  const rows = fresh ? await ranking(true) : [];
  if (!rows.length) return 0;
  const of = new Map(rows.map((r) => [r.id, r]));
  const top = (lang: Lang) => rows.slice(0, 3).map((r, i) => `${["🥇", "🥈", "🥉"][i]} ${html(lang, "{name}: {n} ta so'z", { name: shortName(r.name), n: r.score })}`).join("\n");
  await notifyAll([...new Set([...rows.map((r) => r.id), ...teachers])], (lang, id) => {
    const r = of.get(id), text = `${html(lang, "🏆 <b>O'tgan hafta reytingi</b>")}\n\n${top(lang)}\n\n`;
    if (!r) return text + html(lang, "Jami {n} ta o'quvchi qatnashdi. To'liq ro'yxat ilovada: Guruhlar, Haftalik reyting.", { n: rows.length });
    // Stiker va konfetti faqat birinchi uch o'ringa
    return { text: text + html(lang, "Siz {place}-o'rindasiz: {n} ta so'z. Yangi hafta boshlandi, hamma noldan boshlaydi!", { place: r.place, n: r.score }), ...(r.place <= 3 ? { sticker: "chempion" as const, party: true } : {}) };
  }, url);
  return rows.length;
}
