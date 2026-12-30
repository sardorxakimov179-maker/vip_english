import { after } from "next/server";
import { randomUUID } from "node:crypto";
import type { PoolClient } from "pg";
import { aiStatus, freeReport, freeWriting, makeTest, makeWords, reportStudent, reviewSpeaking, reviewWriting } from "./ai";
import type { Me } from "./auth";
import { ensureBot, ensurePhoto, fmtDate, html, joinGroup, newCode, notifyAll, recipients } from "./bot";
import { inEnglish } from "./content-en";
import { OPEN, courseOf, examOf, lastOpen, mustBeOpen, nextLevel, topLevel } from "./course";
import { COURSE_ID, EXAM_PASS, courseId, isFinal } from "./course-id";
import { AppError, q, tx } from "./db";
import { soonPurged } from "./clean";
import { estimateBand, gradeAnswers, validBand, wordCount } from "./grade";
import { isLang, say, type Lang } from "./i18n";
import { addSignals, assess } from "./integrity";
import { youtubeId } from "./lesson";
import { DraftError, fromDraft } from "./lesson-edit";
import { LESSONS, dropVoices, lessonOf, voices } from "./lessons";
import { LEVELS, isLevel, type Cefr } from "./levels";
import { isAuto, type Skill, type TestContent } from "./types";
import { WEEK, board, ranking } from "./rating";
import { seedTests } from "./seeds";
import { allUnits, isBuiltIn, markUnit, openUnits, saveUnit, type Word } from "./words";
import { SKILLS, cleanContent, hideAnswers } from "./validate";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type In = Record<string, any>;
interface Ctx { me: Me; url: string }
type Action = (i: In, c: Ctx) => Promise<unknown>;

const int = (v: unknown, name = "id") => {
  const n = Number(v);
  if (!Number.isSafeInteger(n) || n < 1) throw new AppError("Noto'g'ri qiymat: {name}", 400, { name });
  return n;
};
const need = <T>(v: T | undefined | null, msg = "Topilmadi."): T => { if (v == null) throw new AppError(msg, 404); return v; };
const name = (v: unknown, max = 120) => {
  const s = typeof v === "string" ? v.trim().slice(0, max) : "";
  if (!s) throw new AppError("Nomini yozing.");
  return s;
};
const TODAY = "(now() at time zone 'Asia/Tashkent')::date";
const WORDS_A_DAY = 10;
const BOX_DAYS = [1, 2, 4, 8, 16, 30]; // to'g'ri topilgan sari so'z kamroq so'raladi
const needLevel = (v: unknown): Cefr => { if (!isLevel(v)) throw new AppError("Darajani tanlang."); return v; };
const isSkill = (s: unknown): Skill => { if (!SKILLS.includes(s as Skill)) throw new AppError("Skill noto'g'ri."); return s as Skill; };

// Guruhga qo'shilishidan oldin muddati tugagan vazifa yangi o'quvchiga hisoblanmaydi
const SINCE = "a.due_at > coalesce(m.joined_at,'-infinity')";
// Uyga vazifa shu o'quvchiga tegishlimi
const MINE = `(a.user_id=$1 or exists(select 1 from members m where m.user_id=$1 and m.group_id=a.group_id and ${SINCE}))`;
// Berilgan vazifalar: nechta o'quvchiga tegishli (guruhdan chiqqan bo'lsa ham topshirgani sanaladi) va nechtasi topshirgan
/** O'qituvchining o'z grammatika testiga dars yozilgan yoki video qo'yilgan bo'lsa, oldidan u ochiladi. Dasturdagi testlarning darsi ID'sidan bilinadi. */
const HAS_LESSON = "(t.skill='grammar' and (coalesce(t.video,'')<>'' or t.lesson is not null)) as lesson";
const GIVEN = `select a.id,a.due_at,t.title,t.skill,coalesce(g.name,u.name) as target,
  case when a.user_id is not null then 1 else (select count(*)::int from (select m.user_id from members m where m.group_id=a.group_id and ${SINCE}
    union select user_id from attempts where assignment_id=a.id and status<>'in_progress') z) end as total,
  (select count(*)::int from attempts where assignment_id=a.id and status<>'in_progress') as done
  from assignments a join tests t on t.id=a.test_id left join groups g on g.id=a.group_id left join users u on u.id=a.user_id`;

/** Ish hali davom etyaptimi. Topshirilgan yoki o'qituvchi bekor qilgan bo'lsa, sababi aniq aytiladi. */
function working(a?: { status: string }) {
  if (!a) throw new AppError("O'qituvchi bu vazifani bekor qilgan.", 404);
  if (a.status !== "in_progress") throw new AppError("Bu test allaqachon topshirilgan.", 409);
}

async function stats(userId: string) {
  const [days, totals, skills, recent] = await Promise.all([
    q(`select d::date::text as day, coalesce(sum(x.seconds),0)::int as seconds
       from generate_series(${TODAY}-6, ${TODAY}, '1 day') d left join activity x on x.day=d::date and x.user_id=$1 group by d order by d`, [userId]),
    q(`select coalesce((select sum(seconds) from activity where user_id=$1),0)::int as seconds,
       count(*) filter (where status<>'in_progress')::int as done,
       coalesce(sum(correct),0)::int as correct, coalesce(sum(total-correct),0)::int as wrong
       from attempts where user_id=$1`, [userId]),
    // Writing va Speaking o'qituvchi qo'ygan bandda, qolganlari foizda
    q(`with r as (select t.skill, case when a.total>0 then 100.0*a.correct/a.total else a.band end as v,
         row_number() over (partition by t.skill order by a.submitted_at desc) n
         from attempts a join tests t on t.id=a.test_id where a.user_id=$1 and a.status='graded')
       select skill, count(*)::int as done, avg(v) filter (where n<=3)::real as value, avg(v) filter (where n between 4 and 6)::real as before from r group by skill`, [userId]),
    q(`select a.id, t.title, t.skill, a.status, a.correct, a.total, a.band, a.seconds, a.submitted_at
       from attempts a join tests t on t.id=a.test_id where a.user_id=$1 and a.status<>'in_progress' order by a.submitted_at desc limit 20`, [userId]),
  ]);
  return { days, ...totals[0], skills, recent };
}

/** Ketma-ket necha kun shug'ullangan. Bugun hali boshlamagan bo'lsa ham, kechagi hisob turadi. */
async function streak(userId: string): Promise<number> {
  const [r] = await q(`with d as (select day, day + (row_number() over (order by day desc))::int as run from activity where user_id=$1 group by day having sum(seconds)>=60)
    select count(*)::int as n from d where run=(select max(run) from d) and (select max(day) from d)>=${TODAY}-1`, [userId]);
  return r.n;
}

/** Kunlik reja: 10 ta so'z va dasturdagi keyingi ish. `busy`: uyga vazifa qilib berilgan testlar, ular alohida turadi. */
async function plan(userId: string, c: Awaited<ReturnType<typeof courseOf>>, busy: Set<string>) {
  const [[w], [p]] = await Promise.all([
    q(`select count(*)::int as n from words where user_id=$1 and seen=${TODAY}`, [userId]),
    q(`select count(*)::int as n from attempts where user_id=$1 and assignment_id is null and status<>'in_progress' and (submitted_at at time zone 'Asia/Tashkent')::date=${TODAY}`, [userId]),
  ]);
  const week = c.weeks.find((x) => x.n === c.current), step = week?.steps.find((x) => x.kind !== "words" && !x.done && !busy.has(x.id));
  const e = !week && c.exam && !c.exam.passed && !c.exam.today && !busy.has(c.exam.id) ? c.exam : null;
  const test = step ? { id: step.id, title: step.title, skill: step.kind, minutes: step.minutes, week: week!.n, status: step.status } : e ? { id: e.id, title: e.title, skill: "grammar", minutes: e.minutes, week: null } : null;
  return { words: Math.min(w.n, WORDS_A_DAY), wordsGoal: WORDS_A_DAY, practiced: p.n > 0, test };
}

/** Ish maqtovga arziydimi: maqsaddagi band yoki shu skill bo'yicha hozirgacha eng yaxshi natija */
async function praise(id: number, band: number): Promise<"target" | "best" | null> {
  const [r] = await q(`select u.target_band as target, (select max(x.band) from attempts x join tests y on y.id=x.test_id
      where x.user_id=a.user_id and y.skill=t.skill and x.status='graded' and x.submitted_at<a.submitted_at) as best
    from attempts a join tests t on t.id=a.test_id join users u on u.id=a.user_id where a.id=$1`, [id]);
  return r?.target && band >= r.target ? "target" : r && r.best !== null && band > r.best ? "best" : null;
}

/** O'qituvchi uchun: oxirgi ishlar qanday bajarilgani */
async function independence(userId: string, lang: Lang) {
  const rows = await q(`select a.id,t.title,t.skill,t.cefr,a.seconds,a.signals,a.answers->>'essay' as essay,a.correct,a.total,a.band,a.submitted_at
    from attempts a join tests t on t.id=a.test_id where a.user_id=$1 and a.status<>'in_progress' order by a.submitted_at desc limit 20`, [userId]);
  const works = rows.flatMap((r) => { const i = assess(r, lang); return i ? [{ ...r, ...i }] : []; });
  const n = (l: string) => works.filter((w) => w.level === l).length;
  const sum = (k: "away" | "awaySec" | "pastes") => works.reduce((x, w) => x + (w.signals[k] ?? 0), 0);
  const [d] = await q(`select count(distinct day)::int as days from activity where user_id=$1 and day>${TODAY}-14 and seconds>=60`, [userId]);
  return { works, total: works.length, ok: n("ok"), check: n("check"), risk: n("risk"), away: sum("away"), awaySec: sum("awaySec"), pastes: sum("pastes"), activeDays: d.days };
}

/** O'quvchi haqida AI uchun ma'lumot. Ism qo'shilmaydi. */
async function studentFacts(id: number, lang: Lang) {
  const [u] = await q("select id,level from users where id=$1", [int(id)]);
  need(u);
  const [st, ind, [hw], [w]] = await Promise.all([stats(u.id), independence(u.id, lang),
    q(`select count(*)::int as given, count(*) filter (where x.status is not null and x.status<>'in_progress')::int as done, count(*) filter (where x.submitted_at>a.due_at)::int as late
       from assignments a left join attempts x on x.assignment_id=a.id and x.user_id=$1 where ${MINE}`, [u.id]),
    q("select count(*)::int as seen, count(*) filter (where box>=3)::int as learned from words where user_id=$1", [u.id])]);
  if (!st.done) throw new AppError("O'quvchi hali birorta ish topshirmagan. AI xulosasi uchun ma'lumot kerak.");
  const facts = JSON.stringify({
    level: u.level, secondsPerDayLast7Days: st.days, activeDaysLast14: ind.activeDays, homework: hw, vocabulary: w,
    skills: st.skills.map((s: { skill: Skill }) => ({ ...s, unit: isAuto(s.skill) ? "percent" : "IELTS band" })),
    recentWorks: ind.works.map((w) => ({ skill: w.skill, level: w.cefr, seconds: w.seconds, correct: w.correct, total: w.total, band: w.band, signs: w.level, reasons: w.reasons, timesLeftApp: w.signals.away ?? 0, secondsAway: w.signals.awaySec ?? 0, pasteAttempts: w.signals.pastes ?? 0 })),
    texts: ind.works.filter((w) => w.essay).slice(0, 3).map((w) => w.essay.slice(0, 1800)),
  });
  return facts;
}

async function writingData(id: number, lang: Lang) {
  const [a] = await q("select a.id,a.user_id,a.content,a.answers,a.signals,a.seconds,t.skill,t.cefr from attempts a join tests t on t.id=a.test_id where a.id=$1 and t.skill='writing' and a.status<>'in_progress'", [id]);
  need(a);
  const earlier = await q(`select a.answers->>'essay' as essay from attempts a join tests t on t.id=a.test_id
    where a.user_id=$1 and t.skill='writing' and a.status<>'in_progress' and a.id<>$2 order by a.submitted_at desc limit 2`, [a.user_id, a.id]);
  return {
    content: a.content as TestContent, essay: (a.answers.essay ?? "") as string, cefr: a.cefr as Cefr,
    facts: JSON.stringify({ activeSeconds: a.seconds, ...(a.signals ?? { note: "not recorded" }), signs: assess({ ...a, essay: a.answers.essay }, lang)?.reasons ?? [] }),
    earlier: earlier.map((e) => (e.essay ?? "").slice(0, 1800)),
  };
}

const both: Record<string, Action> = {
  async attempt({ id }, { me }) {
    const [a] = await q(`select a.id,a.user_id,a.test_id,a.assignment_id,a.status,a.content,a.answers,a.correct,a.total,a.marks,a.ai_review,
      a.band,a.comment,a.seconds,a.signals,a.checked,a.submitted_at,t.title,t.skill,t.cefr,t.level,t.minutes,${HAS_LESSON},u.name as student,
      (s.id is not null and a.submitted_at>s.due_at) as late,
      (select coalesce(json_agg(question order by question),'[]') from recordings where attempt_id=a.id) as recordings
      from attempts a join tests t on t.id=a.test_id join users u on u.id=a.user_id left join assignments s on s.id=a.assignment_id where a.id=$1`, [int(id)]);
    if (!a || (me.role !== "teacher" && a.user_id !== me.id)) throw new AppError("Topilmadi.", 404);
    if (me.role !== "teacher") {
      if (a.status === "in_progress") a.content = hideAnswers(a.content);
      // AI tahlili va kuzatuv belgilari faqat o'qituvchiga
      a.ai_review = null; a.signals = null;
      if (a.status === "graded" && !a.marks) a.praise = await praise(a.id, a.band);
    } else {
      a.ai = (await aiStatus()).ready;
      if (a.status !== "in_progress") a.integrity = assess({ ...a, essay: a.answers.essay }, me.lang);
    }
    return me.lang === "en" ? inEnglish(a) : a;
  },
  async rating({ last, unit }, { me }) { return board(me, !!last, unit ? String(unit) : undefined); },
  /** Grammatika mavzusining darsi: formula, misollar, kichik topshiriqlar va video. Test vaqtiga kirmaydi. */
  async lesson({ id }, { me }) {
    const t = need((await q(`select id,title,cefr,minutes,video,lesson,content->>'passage' as rule,content->>'passageEn' as rule_en,coalesce(jsonb_array_length(content->'questions'),0) as questions
      from tests where id=$1 and skill='grammar' and status<>'deleted'`, [String(id)]))[0]), l = lessonOf(t), ready = LESSONS[t.id]?.video ?? null;
    const [say, [seen], [hw]] = await Promise.all([voices(l ? [l] : []), q("select done from lessons where user_id=$1 and test_id=$2", [me.id, t.id]),
      q(`select a.id from assignments a where ${MINE} and a.test_id=$2 and a.due_at > now() and not exists(select 1 from attempts x where x.assignment_id=a.id and x.user_id=$1 and x.status<>'in_progress') order by a.due_at limit 1`, [me.id, t.id])]);
    return { id: t.id, title: t.title, level: t.cefr, minutes: t.minutes, questions: t.questions, rule: (me.lang === "en" && t.rule_en) || t.rule || "", lesson: l ? { ...l, video: undefined } : null, voices: say, edited: !!t.lesson, builtin: !!LESSONS[t.id],
      video: t.video === null ? ready : t.video ? { id: t.video } : null, changed: t.video !== null && !!ready, done: !!seen?.done, assignment: hw?.id ?? null };
  },
  /** Darsga ketgan vaqt. Oldingi yozuvdan keyin haqiqatda o'tgan vaqtdan ortig'i sanalmaydi. */
  async lessonDone({ id, seconds, done }, { me }) {
    need((await q("select 1 from tests where id=$1 and skill='grammar' and status<>'deleted'", [String(id)]))[0]);
    if (me.role === "teacher") return {};
    const [r] = await q(`insert into lessons as l(user_id,test_id,done) values($1,$2,$3) on conflict(user_id,test_id) do update set done=l.done or excluded.done,at=now()
      returning (select extract(epoch from now()-o.at)::int from lessons o where o.user_id=$1 and o.test_id=$2) as gap`, [me.id, String(id), !!done]);
    const add = Math.floor(Math.max(0, Math.min(Number(seconds) || 0, 900, r.gap ?? 900)));
    if (add) await q(`insert into activity values($1,${TODAY},'grammar',$2) on conflict(user_id,day,skill) do update set seconds=activity.seconds+$2`, [me.id, add]);
    return {};
  },
  /** Darajadagi hamma mavzuning formulalari bitta ro'yxatda. O'qituvchining o'z testiga yozgan darsi ham kiradi. */
  async formulas({ level }) {
    const rows = await q(`select id,title,lesson from tests where cefr=$1 and skill='grammar' and status<>'deleted' and (source='seed' or lesson is not null and status='published' and not archived) order by source<>'seed',id`, [needLevel(level)]);
    const all = rows.map((t) => ({ id: t.id, title: t.title, l: lessonOf(t) })).filter((t) => t.l?.forms.length), say = await voices(all.map((t) => ({ forms: t.l!.forms, uses: [], build: [] })));
    return all.map(({ l, ...t }) => ({ ...t, forms: l!.forms, voices: say }));
  },
  /** Til va ko'rinish. Bot xabarlari ham shu tilda boradi. */
  async prefs({ lang, theme }, { me }) {
    await q("update users set lang=coalesce($2,lang),theme=coalesce($3,theme) where id=$1", [me.id, isLang(lang) ? lang : null, ["auto", "light", "dark"].includes(theme) ? theme : null]);
    return {};
  },
};

const student: Record<string, Action> = {
  async home(_, { me }) {
    const [u] = await q("select target_band,level,coalesce(top,level) as top,week from users where id=$1", [me.id]);
    const [groups, homework, open, st, c, days, week] = await Promise.all([
      q("select g.id,g.name from groups g join members m on m.group_id=g.id where m.user_id=$1 order by g.name", [me.id]),
      q(`select a.id,a.test_id,a.due_at,a.note,t.title,t.skill,t.minutes,${HAS_LESSON},x.id as attempt_id,x.status,x.band,x.correct,x.total
         from assignments a join tests t on t.id=a.test_id left join attempts x on x.assignment_id=a.id and x.user_id=$1
         where ${MINE} and (x.id is not null or a.due_at > now()-interval '30 days')
         order by x.submitted_at desc nulls first, a.due_at < now(), abs(extract(epoch from a.due_at-now())) limit 60`, [me.id]), // muddati yaqini, keyin kechikkani, oxirida topshirilgani
      q(`select a.id,a.test_id,t.title,t.skill from attempts a join tests t on t.id=a.test_id
         where a.user_id=$1 and a.status='in_progress' and a.assignment_id is null order by a.last_beat desc limit 3`, [me.id]),
      stats(me.id), courseOf(me.id, u.level ?? "A1"), streak(me.id), ranking(false),
    ]);
    // Guruh ro'yxatida o'qituvchiga ko'rinadi
    if (u.level && u.week !== c.current) await q("update users set week=$2 where id=$1", [me.id, c.current]);
    const busy = new Set<string>(homework.filter((h) => (!h.status || h.status === "in_progress") && new Date(h.due_at) > new Date()).map((h) => h.test_id));
    const now = c.weeks.find((w) => w.n === c.current);
    const mine = week.find((r) => r.id === me.id);
    return { me, groups, homework, open, stats: st, plan: await plan(me.id, c, busy), target: u.target_band, level: u.level, top: u.top, streak: days,
      course: { level: c.level, done: c.done, total: c.total, weeks: c.weeks.length, week: now ? { n: now.n, title: now.title, done: now.done, total: now.total } : null, exam: c.exam },
      rating: { total: week.length, place: mine?.place ?? null, score: mine?.score ?? 0 } };
  },
  async join({ code }, { me }) {
    return { name: need(await joinGroup(me.id, String(code ?? "")), "Bunday kodli guruh yo'q. Kodni qayta tekshiring.") };
  },
  /** Birinchi tanlov va pastga tushish erkin. Yuqoriga imtihon orqali yoki o'qituvchi o'tkazadi, avval yetib borgan darajaga esa qaytish mumkin. */
  async level({ level }, { me }) {
    const to = needLevel(level), [u] = await q("select level from users where id=$1", [me.id]), top = await topLevel(me.id);
    if (u.level && LEVELS.indexOf(to) > LEVELS.indexOf(top)) throw new AppError("{level} darajasi hali ochilmagan. Avval {from} imtihonidan o'ting.", 409, { level: to, from: top });
    await q("update users set level=$2,top=$3,week=null where id=$1", [me.id, to, u.level ? top : to]);
    return {};
  },
  /** Bitta darajaning dasturi: haftalar, imtihon va o'qituvchi qo'shgan testlar */
  async course({ level }, { me }) {
    const [u] = await q("select level from users where id=$1", [me.id]), own: Cefr = u.level ?? "A1", want = isLevel(level) ? level : own;
    const [c, top, extra] = await Promise.all([courseOf(me.id, want), topLevel(me.id), student.tests({ level: want }, { me, url: "" })]);
    return { ...c, own, top, open: lastOpen(c, top), extra };
  },
  async target({ band }, { me }) {
    if (!validBand(band)) throw new AppError("Band 0 dan 9 gacha bo'lishi kerak.");
    await q("update users set target_band=$2 where id=$1", [me.id, band]);
    return {};
  },
  /** ChatGPT'ga o'tish faqat boshlangan test bo'lmaganda ochiq. Tashlab qo'yilgan mashq bir kundan keyin to'smaydi. */
  async chat(_, { me }) {
    return { open: await q(`select a.id,t.title,t.skill from attempts a join tests t on t.id=a.test_id where a.user_id=$1 and a.status='in_progress'
      and (a.assignment_id is not null or a.last_beat>now()-interval '24 hours') order by a.last_beat desc`, [me.id]) };
  },
  async words({ level: want, unit }, { me }) {
    const [rows, units, [u], played, now] = await Promise.all([
      q(`select word,box,due<=${TODAY} as due from words where user_id=$1 order by due, box`, [me.id]), openUnits(),
      q("select level from users where id=$1", [me.id]), q(`select unit_id,best from scores where user_id=$1 and week=${WEEK}`, [me.id]),
      unit || want ? null : q("select level from users where id=$1", [me.id]).then(async ([x]) => { const c = await courseOf(me.id, x.level ?? "A1"); return c.weeks.find((w) => w.n === c.current)?.steps.filter((s) => s.kind === "words").map((s) => s.id); })]);
    const one = unit ? need(units.find((x) => x.id === unit), "Unit topilmadi.") : null;
    const level: Cefr = one?.level ?? (isLevel(want) ? want : u.level ?? "A1");
    const box = new Map(rows.map((r) => [r.word, r.box])), dueSet = new Set(rows.filter((r) => r.due).map((r) => r.word));
    const pool = new Map(units.flatMap((x) => x.words.map((w) => [w.word, { ...w, level: x.level }] as const)));
    const mine = units.filter((x) => x.level === level);
    // Kunlik so'zlar shu haftaning unitlaridan boshlanadi
    const from = one ? one.words : [...mine.filter((x) => now?.includes(x.id)), ...mine].flatMap((x) => x.words);
    const names = [...new Set(from.map((w) => w.word))];
    // Avval takrorlash vaqti kelganlar, keyin yangilari. Tanlangan unit tugagan bo'lsa, eng kam yodlanganlari.
    const due = one ? names.filter((w) => dueSet.has(w)) : rows.filter((r) => r.due && pool.has(r.word)).map((r) => r.word);
    const fresh = names.filter((w) => !box.has(w)), half = WORDS_A_DAY / 2;
    // Takror ko'payib ketsa ham, har kuni yangi so'z o'rganiladi
    let today = one ? [...due, ...fresh] : [...due.slice(0, half), ...fresh.slice(0, half), ...due.slice(half), ...fresh.slice(half)];
    if (one && !today.length) today = [...names].sort((x, y) => box.get(x) - box.get(y));
    // Tarjimasi bir xil boshqa so'z yozilsa ham to'g'ri: suggest va invite, taklif qilmoq
    const also = (w: Word) => [...pool.values()].filter((x) => x.word !== w.word && x.uz.toLowerCase() === w.uz.toLowerCase()).map((x) => x.word);
    return {
      level, learned: rows.filter((r) => r.box >= 3).length,
      units: mine.map((x) => ({ id: x.id, title: x.title, n: x.n, own: x.own, count: x.words.length, seen: x.words.filter((w) => box.has(w.word)).length, learned: x.words.filter((w) => box.get(w.word) >= 3).length, score: played.find((p) => p.unit_id === x.id)?.best ?? null })),
      session: today.slice(0, WORDS_A_DAY).map((w) => ({ ...pool.get(w)!, box: box.get(w) ?? null, also: also(pool.get(w)!) })),
      all: [...pool.values()].filter((w) => w.level === level),
    };
  },
  async wordsDone({ results, seconds }, { me }) {
    const all = new Set((await allUnits()).flatMap((x) => x.words.map((w) => w.word)));
    const list = (Array.isArray(results) ? results : []).filter((r) => all.has(r?.word)).slice(0, WORDS_A_DAY);
    for (const r of list) {
      const [old] = await q(`select box,due<=${TODAY} as due from words where user_id=$1 and word=$2`, [me.id, r.word]);
      // Muddatidan oldin qayta mashq qilingan so'z "yodlangan" bo'lib ketmasin
      if (r.ok && old && !old.due) { await q(`update words set seen=${TODAY} where user_id=$1 and word=$2`, [me.id, r.word]); continue; }
      const box = r.ok ? Math.min((old?.box ?? 0) + 1, BOX_DAYS.length) : 0;
      await q(`insert into words values($1,$2,$3,${TODAY}+$4::int,${TODAY}) on conflict(user_id,word) do update set box=$3,due=${TODAY}+$4::int,seen=${TODAY}`,
        [me.id, r.word, box, box ? BOX_DAYS[box - 1] : 1]);
    }
    const add = Math.floor(Math.max(0, Math.min(Number(seconds) || 0, list.length * 20)));
    if (add) await q(`insert into activity values($1,${TODAY},'vocabulary',$2) on conflict(user_id,day,skill) do update set seconds=activity.seconds+$2`, [me.id, add]);
    return {};
  },
  /** Unit sahifasi: so'zlari, shaxsiy rekord va shu haftalik reyting */
  async unit({ id }, { me }) {
    const u = need((await openUnits()).find((x) => x.id === id), "Unit topilmadi.");
    const [rows, [r], rating] = await Promise.all([q("select word,box from words where user_id=$1", [me.id]),
      q("select max(best)::int as best from scores where user_id=$1 and unit_id=$2", [me.id, u.id]), board(me, false, u.id)]);
    const box = new Map(rows.map((x) => [x.word, x.box]));
    return { id: u.id, title: u.title, level: u.level, words: u.words.map((w) => ({ ...w, box: box.get(w.word) ?? null })), best: r.best, rating };
  },
  /** 60 soniyalik unit o'yini natijasi. To'g'ri javoblarni server qayta sanaydi. */
  async game({ unit, answers }, { me }) {
    const u = need((await openUnits()).find((x) => x.id === unit), "Unit topilmadi.");
    const list = (Array.isArray(answers) ? answers : []).slice(0, 120), of = new Map(u.words.map((w) => [w.word, w]));
    const score = list.filter((a) => { const w = of.get(a?.[0]); return w && (a[1] === w.uz || a[1] === w.word); }).length;
    const [r] = await q(`insert into scores(week,unit_id,user_id,best) values(${WEEK},$1,$2,$3) on conflict(week,unit_id,user_id)
      do update set plays=scores.plays+1, at=case when excluded.best>scores.best then now() else scores.at end, best=greatest(scores.best,excluded.best) returning best`, [u.id, me.id, score]);
    if (list.length >= 5) await q(`insert into activity values($1,${TODAY},'vocabulary',60) on conflict(user_id,day,skill) do update set seconds=activity.seconds+60`, [me.id]);
    return { score, best: r.best, rating: await board(me, false, u.id) };
  },
  /** O'qituvchi qo'shgan (yoki arxivdan qaytargan) testlar: dasturdan tashqari mashqlar */
  async tests({ level }, { me }) {
    return q(`select t.id,t.title,t.skill,t.cefr,t.level,t.minutes,t.source,${HAS_LESSON},coalesce(jsonb_array_length(t.content->'questions'),0) as questions,
      (select max(band) from attempts where test_id=t.id and user_id=$1 and status='graded') as best,
      (select max(round(100.0*correct/total))::int from attempts where test_id=t.id and user_id=$1 and total>0) as percent,
      (select count(*)::int from attempts where test_id=t.id and user_id=$1 and status<>'in_progress') as tries
      from tests t where ${OPEN} and t.cefr=$2 and t.id !~ $3 order by t.source<>'seed' desc, t.sort, t.created_at desc`, [me.id, needLevel(level), COURSE_ID.source]);
  },
  async start({ testId, assignmentId }, { me }) {
    let aid = assignmentId ? int(assignmentId) : null;
    if (aid) need((await q(`select 1 from assignments a where ${MINE} and a.id=$2 and a.test_id=$3`, [me.id, aid, testId]))[0]);
    else {
      const [hw] = await q(`select a.id, exists(select 1 from attempts where user_id=$1 and test_id=$2 and assignment_id is null and status='in_progress') as begun
        from assignments a where ${MINE} and a.test_id=$2 and a.due_at > now()
        and not exists(select 1 from attempts x where x.assignment_id=a.id and x.user_id=$1 and x.status<>'in_progress') order by a.due_at limit 1`, [me.id, testId]);
      if (hw && !hw.begun) throw new AppError("Bu test sizga uyga vazifa qilib berilgan. Uni bosh sahifadan boshlang.");
      if (hw) aid = hw.id;
    }
    // Boshlangan mashq keyin vazifa qilib berilsa, o'sha ish vazifaga aylanadi: javoblar yo'qolmaydi, to'g'ri javoblar esa oldindan ko'rinmaydi
    if (aid) await q(`update attempts set assignment_id=$3 where user_id=$1 and test_id=$2 and assignment_id is null and status='in_progress'
      and not exists(select 1 from attempts where user_id=$1 and assignment_id=$3)`, [me.id, testId, aid]);
    const [t] = await q(`select id,content from tests where id=$1 and (${OPEN} or $2::int is not null
      or exists(select 1 from attempts where user_id=$3 and test_id=$1 and status='in_progress'))`, [testId, aid, me.id]);
    need(t);
    if (!aid && courseId(t.id) && !(await q("select 1 from attempts where user_id=$1 and test_id=$2 and assignment_id is null and status='in_progress'", [me.id, t.id])).length) await mustBeOpen(me.id, t.id);
    await q("insert into attempts(user_id,test_id,assignment_id,content,signals) values($1,$2,$3,$4,jsonb_build_object('v',1)) on conflict do nothing", [me.id, t.id, aid, JSON.stringify(examOf(t.content))]);
    const [a] = await q(`select id,status from attempts where user_id=$1 and test_id=$2 and assignment_id is not distinct from $3
      order by (status='in_progress') desc, id desc limit 1`, [me.id, t.id, aid]);
    // Tanaffusdagi vaqt darsga qo'shilmasin
    await q(`update attempts set last_beat=now(), signals=case when signals is not null and last_beat < now()-interval '1 minute'
      then jsonb_set(signals,'{resumed}',to_jsonb(coalesce((signals->>'resumed')::int,0)+1)) else signals end where id=$1 and status='in_progress'`, [a.id]);
    return a;
  },
  async save({ id, answers, active, signals }, { me }) {
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(answers ?? {}).slice(0, 80))
      if (/^\d{1,2}$|^essay$/.test(k) && typeof v === "string") clean[k] = v.slice(0, 20000);
    return tx(async (c) => {
      const { rows: [a] } = await c.query(`select a.id,a.status,a.signals,a.checked,a.answers,t.skill,extract(epoch from now()-a.last_beat)::float as gap from attempts a join tests t on t.id=a.test_id
        where a.id=$1 and a.user_id=$2 for update of a`, [int(id), me.id]);
      working(a);
      for (const k of Object.keys(a.checked)) clean[k] = a.answers[k]; // tekshirilgan javob o'zgarmaydi
      // Vaqtni server hisoblaydi: o'quvchi haqiqatda o'tgan vaqtdan ko'pini yoza olmaydi. Internet uzilib turgan vaqt ham sanaladi, ko'pi bilan yarim soat.
      const add = Math.floor(Math.max(0, Math.min(Number(active) || 0, a.gap + 1, 1800)));
      await c.query("update attempts set answers=$2, seconds=seconds+$3, signals=$4, last_beat=now() where id=$1",
        [a.id, JSON.stringify(clean), add, a.signals ? JSON.stringify(addSignals(a.signals, signals)) : null]);
      if (add) await c.query(`insert into activity values($1,${TODAY},$2,$3) on conflict(user_id,day,skill) do update set seconds=activity.seconds+$3`, [me.id, a.skill, add]);
      return {};
    });
  },
  /** Mashqda bitta javobni darhol tekshirish. Javob shu bilan qulflanadi, to'g'ri javobning o'zi yuborilmaydi. */
  async check({ id, n, answer }, { me }) {
    return tx(async (c) => {
      const { rows: [a] } = await c.query(`select a.id,a.status,a.test_id,a.assignment_id,a.content,a.checked,t.skill from attempts a join tests t on t.id=a.test_id
        where a.id=$1 and a.user_id=$2 for update of a`, [int(id), me.id]);
      working(a);
      if (a.assignment_id) throw new AppError("Uyga vazifada javoblar topshirgandan keyin tekshiriladi.");
      if (isFinal(a.test_id)) throw new AppError("Haftalik test va imtihonda javoblar topshirgandan keyin tekshiriladi.");
      const question = need(isAuto(a.skill) && Number.isInteger(n) ? a.content.questions?.[n] : null);
      if (Object.hasOwn(a.checked, n)) return { ok: a.checked[n] };
      const given = typeof answer === "string" ? answer.trim().slice(0, 500) : "";
      if (!given) throw new AppError("Avval javobni belgilang.");
      const ok = gradeAnswers([question], { 0: given }).correct === 1;
      await c.query("update attempts set answers=answers||jsonb_build_object($2::text,$3::text), checked=checked||jsonb_build_object($2::text,$4::boolean) where id=$1", [a.id, String(n), given, ok]);
      return { ok };
    });
  },
  async submit({ id }, { me, url }) {
    const res = await tx(async (c) => {
      const { rows: [a] } = await c.query(`select a.id,a.status,a.test_id,a.assignment_id,a.content,a.answers,t.skill,t.cefr,t.title from attempts a join tests t on t.id=a.test_id
        where a.id=$1 and a.user_id=$2 for update of a`, [int(id), me.id]);
      working(a);
      // Mashq ochiq turganda shu test vazifa qilib berilgan bo'lsa, ish vazifa hisoblanadi
      if (!a.assignment_id) await c.query(`update attempts set assignment_id=(select a.id from assignments a where ${MINE} and a.test_id=$2 and a.due_at > now()
        and not exists(select 1 from attempts x where x.assignment_id=a.id and x.user_id=$1) order by a.due_at limit 1) where id=$3`, [me.id, a.test_id, a.id]);
      const save = (best: number) => courseId(a.test_id) && c.query(`insert into progress(user_id,test_id,best) values($1,$2,$3) on conflict(user_id,test_id)
        do update set best=greatest(progress.best,excluded.best), at=case when excluded.best>progress.best then now() else progress.at end`, [me.id, a.test_id, Math.round(best)]);
      if (isAuto(a.skill)) {
        const g = gradeAnswers(a.content.questions ?? [], a.answers), part = g.total ? (100 * g.correct) / g.total : 0;
        await c.query("update attempts set status='graded',marks=$2,correct=$3,total=$4,band=$5,submitted_at=now() where id=$1",
          [a.id, JSON.stringify(g.marks), g.correct, g.total, a.skill === "listening" || a.skill === "reading" ? estimateBand(g.correct, g.total, a.cefr) : null]);
        const level = part >= EXAM_PASS ? await passExam(c, me.id, a.test_id) : null;
        await save(part);
        return { ...a, auto: true, level };
      }
      const essay = String(a.answers.essay ?? "");
      if (a.skill === "writing" && !essay.trim()) throw new AppError("Avval matn yozing.");
      const said = a.skill === "speaking" ? (await c.query("select 1 from recordings where attempt_id=$1", [a.id])).rowCount ?? 0 : 0;
      if (a.skill === "speaking" && !said) throw new AppError("Avval kamida bitta javobni ovozda yozing.");
      // Chala yozilgan ish haftani tugatmaydi: matn uzunligi yoki aytilgan javoblar ulushi hisoblanadi
      await save(100 * Math.min(1, a.skill === "writing" ? wordCount(essay) / (a.content.minWords || 1) : said / (a.content.questions?.length || 1)));
      await c.query("update attempts set status='submitted',submitted_at=now() where id=$1", [a.id]);
      return { ...a, auto: false, level: null };
    });
    if (!res.auto || res.level) after(async () => {
      const { teacherIds } = await import("./auth");
      const up = res.level;
      await notifyAll(teacherIds(), (lang) => up ? (up.to ? html(lang, "🎉 <b>{name}</b> {from} imtihonidan o'tdi va {to} darajasiga chiqdi.", { name: me.name, from: up.from, to: up.to }) : html(lang, "🎉 <b>{name}</b> {from} imtihonidan o'tdi va dasturni to'liq tugatdi.", { name: me.name, from: up.from })) : html(lang, "📝 <b>{name}</b> “{title}” ishini topshirdi. Tekshirishingiz kerak.", { name: me.name, title: say(lang, res.title) }), url);
    });
    return { id: res.id, level: res.level };
  },
};

/** Imtihondan o'tgan o'quvchi keyingi darajaga chiqadi. Avval o'tib bo'lgan darajaning imtihoni hech narsani o'zgartirmaydi. */
async function passExam(c: PoolClient, userId: string, testId: string): Promise<{ from: Cefr; to: Cefr | null } | null> {
  const id = courseId(testId);
  if (!id?.exam) return null;
  const to = nextLevel(id.level);
  if (!to) return (await c.query("select 1 from progress where user_id=$1 and test_id=$2 and best>=$3", [userId, testId, EXAM_PASS])).rowCount ? null : { from: id.level, to };
  const r = await c.query("update users set level=$2,top=$2,week=null where id=$1 and coalesce(top,level,'A1')=$3", [userId, to, id.level]);
  return r.rowCount ? { from: id.level, to } : null;
}

const teacher: Record<string, Action> = {
  async home(_, { me, url }) {
    after(() => ensurePhoto(url));
    const [bot, ai, groups, queue, homework] = await Promise.all([
      ensureBot(url), aiStatus(),
      q(`select g.id,g.name,g.code,count(m.user_id)::int as students from groups g left join members m on m.group_id=g.id group by g.id order by g.name`),
      teacher.queue({}, { me, url }),
      q(`${GIVEN} where a.due_at > now()-interval '14 days' order by a.due_at desc limit 40`),
    ]);
    return { me, bot, ai, groups, queue, homework };
  },
  async queue(_, { me }) {
    const rows = await q(`select a.id,t.title,t.skill,t.cefr,u.name as student,a.submitted_at,a.seconds,a.signals,a.answers->>'essay' as essay
      from attempts a join tests t on t.id=a.test_id join users u on u.id=a.user_id where a.status='submitted' order by a.submitted_at limit 100`);
    return rows.map(({ signals, essay, ...r }) => ({ ...r, integrity: assess({ ...r, signals, essay } as Parameters<typeof assess>[0], me.lang) }));
  },
  async groupCreate({ name: n }) {
    return (await q("insert into groups(name,code) values($1,$2) returning id", [name(n), newCode()]))[0];
  },
  async groupRename({ id, name: n }) { await q("update groups set name=$2 where id=$1", [int(id), name(n)]); return {}; },
  async groupDelete({ id }) {
    await q("delete from attempts where status='in_progress' and assignment_id in (select id from assignments where group_id=$1)", [int(id)]);
    await q("delete from groups where id=$1", [int(id)]);
    return {};
  },
  async group({ id }) {
    const [g] = await q("select id,name,code from groups where id=$1", [int(id)]);
    need(g);
    const students = await q(`select u.id,u.name,u.level,u.week,u.last_seen,
      coalesce((select sum(seconds) from activity where user_id=u.id and day>${TODAY}-7),0)::int as week_seconds,
      h.given, h.done from members m join users u on u.id=m.user_id
      cross join lateral (select count(*)::int as given, count(x.id)::int as done from assignments a left join attempts x on x.assignment_id=a.id and x.user_id=u.id and x.status<>'in_progress'
        where a.user_id=u.id or (a.group_id=$1 and ${SINCE})) h
      where m.group_id=$1 order by u.name`, [g.id]);
    return { ...g, students };
  },
  async memberRemove({ groupId, userId }) {
    const who = [int(groupId), int(userId)];
    await q("delete from attempts where user_id=$2 and status='in_progress' and assignment_id in (select id from assignments where group_id=$1)", who);
    await q("delete from members where group_id=$1 and user_id=$2", who);
    return {};
  },
  async student({ id }, { me }) {
    const [u] = await q("select id,name,username,target_band,level,ai_report,last_seen from users where id=$1", [int(id)]);
    need(u);
    const [st, ind, [w], c] = await Promise.all([stats(u.id), independence(u.id, me.lang),
      q("select count(*)::int as seen, count(*) filter (where box>=3)::int as learned from words where user_id=$1", [u.id]), courseOf(u.id, u.level ?? "A1")]);
    return { ...u, course: { level: c.level, current: c.current, done: c.done, total: c.total, exam: c.exam, weeks: c.weeks.map(({ steps, ...x }) => ({ ...x, steps: steps.map((s) => ({ kind: s.kind, done: s.done })) })) }, words: w, ai: (await aiStatus()).ready, stats: st, independence: { ...ind, works: ind.works.filter((w) => w.level !== "ok").map(({ id: wid, title, skill, level, reasons }) => ({ id: wid, title, skill, level, reasons })) } };
  },
  async studentLevel({ id, level }) { await q("update users set level=$2,top=$2,week=null where id=$1", [int(id), needLevel(level)]); return {}; },
  /** AI o'quvchining hamma ma'lumotini ko'rib, o'qituvchiga xulosa yozadi */
  async aiStudent({ id }, { me }) {
    const report = { ...(await reportStudent(await studentFacts(int(id), me.lang), me.lang)), at: new Date().toISOString() };
    await q("update users set ai_report=$2 where id=$1", [int(id), JSON.stringify(report)]);
    return report;
  },
  /** Kalitsiz yo'l: o'qituvchi shu matnni bepul ChatGPT'ga o'zi qo'yadi */
  async studentPrompt({ id }, { me }) { return { text: freeReport(await studentFacts(int(id), me.lang), me.lang) }; },
  async attemptPrompt({ id }, { me }) { return { text: freeWriting(await writingData(int(id), me.lang), me.lang) }; },
  async tests() {
    return q(`select id,title,skill,cefr,level,minutes,source,status,archived,edited from tests where status<>'deleted' order by (status='draft') desc, source<>'seed' desc, sort, created_at desc`);
  },
  async test({ id }) { return need((await q("select id,title,skill,cefr,level,minutes,source,status,archived,edited,content from tests where id=$1 and status<>'deleted'", [id]))[0]); },
  async testSave({ id, title, skill, cefr, minutes, content, publish }) {
    const sk = isSkill(skill), lv = needLevel(cefr);
    const old = id ? need((await q("select skill,status from tests where id=$1 and status<>'deleted'", [id]))[0]) : null;
    if (old && old.skill !== sk) throw new AppError("Test skillini o'zgartirib bo'lmaydi.");
    if (id && courseId(id)?.exam) throw new AppError("Imtihon savollari haftalik mashqlardan yig'iladi, uni tahrirlab bo'lmaydi.");
    // Bir marta tasdiqlangan test qoralamaga qaytmaydi va chala holda saqlanmaydi
    const ready = !!publish || (!!old && old.status !== "draft");
    const mins = Math.min(180, Math.max(1, Math.round(Number(minutes)) || 15));
    const tid = id ?? `t-${randomUUID()}`;
    await q(`insert into tests(id,title,skill,cefr,minutes,source,status,content) values($1,$2,$3,$4,$5,'own',$6,$7)
      on conflict(id) do update set title=$2,cefr=$4,minutes=$5,status=case when tests.status='hidden' then 'hidden' else $6 end,content=$7,edited=(tests.source='seed')`,
      [tid, name(title, 200), sk, lv, mins, ready ? "published" : "draft", JSON.stringify(cleanContent(sk, content ?? {}, ready))]);
    return { id: tid };
  },
  /** Darsdagi YouTube video. Bo'sh havola videoni olib tashlaydi, `reset` tayyorini qaytaradi. */
  async testVideo({ id, url, reset }) {
    const text = String(url ?? "").trim(), v = reset ? null : text ? youtubeId(text) : "";
    if (text && !v && !reset) throw new AppError("Bu YouTube videosining havolasi emas. YouTube'da videoni ochib, Ulashish orqali havolasini nusxalang.");
    need((await q("update tests set video=$2 where id=$1 and skill='grammar' and status<>'deleted' returning id", [String(id), v]))[0]);
    return {};
  },
  /** Dars matni. `reset`: tayyor dars asl holiga qaytadi, o'z testida esa dars olib tashlanadi. */
  async lessonSave({ id, draft, reset }) {
    if (isFinal(String(id))) throw new AppError("Topilmadi.", 404);
    let l = null;
    if (!reset) try { l = fromDraft(draft); } catch (e) { if (e instanceof DraftError) throw new AppError(e.text, 400, e.vars); throw e; }
    need((await q("update tests set lesson=$2 where id=$1 and skill='grammar' and status<>'deleted' returning id", [String(id), l && JSON.stringify(l)]))[0]);
    await dropVoices();
    return {};
  },
  /** O'zgartirilgan tayyor testni ilova bilan kelgan holiga qaytaradi */
  async testReset({ id }) {
    const t = need(seedTests().find((x) => x.id === id), "Bu tayyor test emas.");
    await q("update tests set title=$2,level=$3,minutes=$4,content=$5,cefr=$6,edited=false where id=$1", [t.id, t.title, t.level, t.minutes, JSON.stringify(t.content), t.cefr]);
    await q("delete from audio where test_id=$1 and not exists(select 1 from attempts where test_id=$1 and content->>'audio'='db')", [t.id]);
    return {};
  },
  /** Tahrirlanadigan nusxa: asli o'zgarmaydi, yuklangan audio ham o'tadi */
  async testCopy({ id }, { me }) {
    const nid = `t-${randomUUID()}`;
    const r = await q(`insert into tests(id,title,skill,cefr,level,minutes,source,status,content,video,lesson)
      select $2,left(title,180)||$3,skill,cefr,level,minutes,'own','draft',content,video,lesson from tests where id=$1 and status<>'deleted' returning id`, [id, nid, ` ${say(me.lang, "(nusxa)")}`]);
    need(r[0]);
    await q("insert into audio select $2,mime,data from audio where test_id=$1", [id, nid]);
    return { id: nid };
  },
  /** Yashirilgan test o'quvchiga ko'rinmaydi, natijalari saqlanadi */
  async testHide({ id, hide }) {
    await q("update tests set status=$2 where id=$1 and status in ('published','hidden')", [id, hide ? "hidden" : "published"]);
    return {};
  },
  /** Arxivdagi test o'qituvchining asosiy ro'yxatidan ham olinadi. Berilgan vazifalar davom etadi. */
  async testArchive({ id, on }) { await q("update tests set archived=$2 where id=$1", [id, !!on]); return {}; },
  /** Arxivdagi narsalar va o'chirilgan tayyor mashqlar soni */
  async archive() {
    const [tests, units, [d]] = await Promise.all([
      q("select id,title,skill,cefr,source,status,archived from tests where archived and status<>'deleted' order by cefr,sort,created_at"), allUnits(),
      q("select (select count(*) from tests where source='seed' and status='deleted')::int + (select count(*) from units where deleted)::int as n")]);
    return { tests, units: units.filter((u) => u.archived).map(({ words, ...u }) => ({ ...u, count: words.length })), deleted: d.n };
  },
  /** O'chirilgan tayyor test va unitlarni qaytaradi */
  async restore() {
    await q("update tests set status='published',archived=false where source='seed' and status='deleted'");
    await q("update units set deleted=false,archived=false,hidden=false where deleted");
    return {};
  },
  async unit({ id }) { return need((await allUnits()).find((x) => x.id === id), "Unit topilmadi."); },
  async units() { return (await allUnits()).map(({ words, ...u }) => ({ ...u, count: words.length })); },
  async unitSave({ id, level, title, text }) {
    if (id && !isBuiltIn(id)) need((await q("select 1 from units where id=$1", [id]))[0], "Unit topilmadi.");
    const uid = id || `u-${randomUUID()}`;
    await saveUnit(uid, level, title, text);
    return { id: uid };
  },
  /** O'z uniti butunlay o'chadi, tayyor unit ro'yxatlardan olinadi */
  async unitDelete({ id }) {
    if (isBuiltIn(String(id))) await markUnit(String(id), "deleted", true); else await q("delete from units where id=$1", [String(id)]);
    return {};
  },
  async unitReset({ id }) { if (isBuiltIn(String(id))) await q("delete from units where id=$1", [String(id)]); return {}; },
  async unitHide({ id, hide }) { await markUnit(String(id), "hidden", !!hide); return {}; },
  async unitArchive({ id, on }) { await markUnit(String(id), "archived", !!on); return {}; },
  async aiWords({ text, level }) {
    const body = typeof text === "string" ? text.trim().slice(0, 5000) : "";
    if (body.length < 2) throw new AppError("Mavzuni yoki so'zlarni yozing.");
    return { text: await makeWords(body, needLevel(level)) };
  },
  /** Test va u bilan berilgan vazifalar o'chadi. Topshirilgan ishlar bo'lsa, natijalari saqlanib qoladi. */
  async testDelete({ id }) {
    await q("delete from attempts where test_id=$1 and status='in_progress'", [id]);
    await q("delete from assignments where test_id=$1", [id]);
    await q("delete from tests t where id=$1 and source<>'seed' and not exists(select 1 from attempts where test_id=t.id)", [id]);
    await q("update tests set status='deleted',archived=false where id=$1", [id]);
    return {};
  },
  async aiTest({ skill, mode, text, level, studentId }) {
    const sk = isSkill(skill), lv = needLevel(level);
    let body = typeof text === "string" ? text.trim().slice(0, 15000) : "";
    if (mode === "mistakes") {
      const rows = await q(`select t.skill,a.content,a.marks,a.ai_review from attempts a join tests t on t.id=a.test_id
        where a.user_id=$1 and t.skill=$2 and a.status='graded' order by a.submitted_at desc limit 5`, [int(studentId), sk]);
      body = rows.flatMap((r) => r.marks
        ? r.marks.flatMap((m: { ok: boolean; given: string; answer: string }, i: number) => m.ok ? [] : [`Question: ${r.content.questions[i].prompt} | wrong answer: ${m.given || "(empty)"} | correct: ${m.answer}`])
        : (r.ai_review?.errors ?? []).map((e: { wrong: string; right: string }) => `${e.wrong} -> ${e.right}`)).slice(0, 25).join("\n");
      if (!body) throw new AppError("Bu skill bo'yicha hali xatolar yo'q. O'quvchi avval test ishlashi kerak.");
    } else if (mode !== "topic" && mode !== "import") throw new AppError("Noto'g'ri usul.");
    if (body.length < 3) throw new AppError("Mavzu yoki matnni yozing.");
    const t = await makeTest({ skill: sk, mode, text: body, level: lv });
    const id = `t-${randomUUID()}`;
    await q("insert into tests(id,title,skill,cefr,minutes,source,status,content) values($1,$2,$3,$4,$5,'ai','draft',$6)",
      [id, (t.title || "AI test").slice(0, 200), sk, lv, t.minutes, JSON.stringify(cleanContent(sk, t.content as TestContent, false))]);
    return { id };
  },
  async assign({ testId, groupId, userId, dueAt, note }, { url }) {
    // Izoh: har qatorda bitta topshiriq
    const steps = String(note ?? "").split("\n").map((l) => l.trim()).filter(Boolean), text = steps.join("\n");
    if (text.length > 2100) throw new AppError("Izoh juda uzun: 2000 belgigacha yozing.");
    const due = new Date(dueAt);
    if (!(due.getTime() > Date.now())) throw new AppError("Muddat kelajakdagi vaqt bo'lishi kerak.");
    const [t] = await q(`select title from tests where id=$1 and ${OPEN}`, [testId]);
    need(t, "Bu test o'quvchilarga ochiq emas. Avval uni tasdiqlang yoki oching.");
    if (!!groupId === !!userId) throw new AppError("Guruh yoki o'quvchini tanlang.");
    const [a] = await q("insert into assignments(test_id,group_id,user_id,due_at,note) values($1,$2,$3,$4,$5) returning id,group_id,user_id",
      [testId, groupId ? int(groupId) : null, userId ? int(userId) : null, due, text]);
    const list = steps.length > 1 ? steps.map((x, i) => `${i + 1}. ${x}`).join("\n") : text;
    after(async () => notifyAll(await recipients(a), (lang) => [html(lang, "📚 <b>Yangi uyga vazifa</b>\n{title}\n⏳ Muddati: {due}", { title: say(lang, t.title), due: fmtDate(due, lang) }),
      steps.length > 1 && html(lang, "\n<b>Vazifada {n} ta ish bor:</b>", { n: steps.length }), list && html(lang, "{list}", { list: steps.length > 1 ? list : `\n${list}` })].filter(Boolean).join("\n"), url));
    return { id: a.id };
  },
  async assignment({ id }, { me }) {
    const [a] = await q(`select a.id,a.group_id,a.user_id,a.due_at,a.note,t.title,t.skill,coalesce(g.name,u.name) as target
      from assignments a join tests t on t.id=a.test_id left join groups g on g.id=a.group_id left join users u on u.id=a.user_id where a.id=$1`, [int(id)]);
    need(a);
    const rows = await q(`select u.id,u.name,x.id as attempt_id,x.status,x.band,x.correct,x.total,x.signals,x.answers->>'essay' as essay,coalesce(x.seconds,0) as seconds,(x.submitted_at>$2) as late
      from users u left join attempts x on x.user_id=u.id and x.assignment_id=$1
      where u.id=$4 or u.id in (select user_id from members where group_id=$3 and $2 > coalesce(joined_at,'-infinity')) or x.id is not null order by u.name`, [a.id, a.due_at, a.group_id, a.user_id]);
    return { ...a, students: rows.map(({ signals, essay, ...r }) => ({ ...r,
      integrity: r.status && r.status !== "in_progress" ? assess({ ...r, skill: a.skill, signals, essay } as Parameters<typeof assess>[0], me.lang) : null })) };
  },
  async assignmentDelete({ id }) {
    // Topshirilgan ishlar natijasi qoladi, boshlanmay qolganlari o'chadi
    await q("delete from attempts where assignment_id=$1 and status='in_progress'", [int(id)]);
    await q("delete from assignments where id=$1", [int(id)]);
    return {};
  },
  async cleanList() {
    const [homework, units, tests, soon] = await Promise.all([
      q(`${GIVEN} order by a.due_at limit 300`),
      allUnits(),
      q(`select id,title,cefr,skill,source from tests where not archived and status<>'deleted' order by source='seed', sort, created_at`), soonPurged()]);
    return { homework, tests, soon, units: units.filter((u) => !u.archived).sort((a, b) => Number(b.own) - Number(a.own)).map(({ words, ...u }) => ({ ...u, count: words.length })) };
  },
  /** Belgilanganlarni o'chiradi. Tayyor yoki o'quvchi ishlagan narsa arxivga tushadi. */
  async clean({ kind, ids }, ctx) {
    if (!Array.isArray(ids) || !ids.length || ids.length > 300) throw new AppError("O'chiriladigan narsani belgilang.");
    let deleted = 0, archived = 0;
    if (kind === "homework") for (const id of ids) { await teacher.assignmentDelete({ id }, ctx); deleted++; }
    else if (kind === "units") for (const id of ids.map(String)) {
      if (isBuiltIn(id)) { await markUnit(id, "archived", true); archived++; } else { await teacher.unitDelete({ id }, ctx); deleted++; }
    } else if (kind === "tests") {
      const list = ids.map(String);
      deleted = (await q("delete from tests t where id=any($1) and source<>'seed' and not exists(select 1 from attempts where test_id=t.id) returning id", [list])).length;
      archived = (await q("update tests set archived=true where id=any($1) and not archived and status<>'deleted' returning id", [list])).length;
    } else throw new AppError("Noto'g'ri bo'lim.");
    return { deleted, archived };
  },
  async aiReview({ id }, { me }) {
    const [a] = await q("select a.id,a.content,t.skill from attempts a join tests t on t.id=a.test_id where a.id=$1 and a.status<>'in_progress'", [int(id)]);
    need(a);
    let r;
    if (a.skill === "writing") r = await reviewWriting(await writingData(a.id, me.lang), me.lang);
    else if (a.skill === "speaking") {
      const recs = await q("select question,mime,data from recordings where attempt_id=$1 order by question", [a.id]);
      if (!recs.length) throw new AppError("Ovozli javoblar saqlash muddati tugab, o'chirilgan.");
      r = await reviewSpeaking(a.content, recs, me.lang);
    } else throw new AppError("Bu test avtomatik tekshirilgan.");
    await q("update attempts set ai_review=$2 where id=$1", [a.id, JSON.stringify(r)]);
    return r;
  },
  async grade({ id, band, comment }, { url }) {
    if (!validBand(band)) throw new AppError("Bahoni tanlang.");
    const [a] = await q(`with old as (select status from attempts where id=$1) update attempts a set band=$2,comment=$3,status='graded' from tests t
      where a.id=$1 and t.id=a.test_id and t.skill in ('writing','speaking') and a.status<>'in_progress' returning a.id,a.user_id,t.title,(select status from old) as was`,
      [int(id), band, String(comment ?? "").trim().slice(0, 4000)]);
    need(a);
    after(async () => {
      const why = a.was === "submitted" ? await praise(a.id, band) : null; // baho keyin o'zgartirilsa, qayta tabriklanmaydi
      await notifyAll([a.user_id], (lang) => {
        const text = html(lang, "✅ <b>{title}</b> tekshirildi. Bahoingiz: <b>{band}</b>", { title: say(lang, a.title), band: band.toFixed(1) });
        return why ? { sticker: "zor", party: true, text: `${text}\n\n${html(lang, why === "target" ? "🎯 Maqsadingizga yetdingiz. Zo'r!" : "🚀 Bu sizning eng yaxshi natijangiz. Zo'r!")}` } : text;
      }, url);
    });
    return {};
  },
};

export async function run(action: string, input: In, ctx: Ctx) {
  const own = ctx.me.role === "teacher" ? teacher : student;
  const fn = Object.hasOwn(own, action) ? own[action] : Object.hasOwn(both, action) ? both[action] : null;
  if (!fn) throw new AppError("Bu amal sizga ruxsat etilmagan.", 403);
  return fn(input, ctx);
}
