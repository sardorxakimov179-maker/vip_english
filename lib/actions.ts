import { after } from "next/server";
import { randomUUID } from "node:crypto";
import { aiStatus, freeReport, freeWriting, makeTest, makeWords, reportStudent, reviewSpeaking, reviewWriting } from "./ai";
import type { Me } from "./auth";
import { ensureBot, fmtDate, joinGroup, newCode, notifyAll, recipients } from "./bot";
import { AppError, q, tx } from "./db";
import { soonPurged } from "./clean";
import { estimateBand, gradeAnswers, validBand } from "./grade";
import { addSignals, assess } from "./integrity";
import { isLevel, type Cefr } from "./levels";
import type { Skill, TestContent } from "./types";
import { allUnits, hideUnit, isBuiltIn, saveUnit } from "./words";
import { SKILLS, cleanContent, hideAnswers } from "./validate";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type In = Record<string, any>;
interface Ctx { me: Me; url: string }
type Action = (i: In, c: Ctx) => Promise<unknown>;

const int = (v: unknown, name = "id") => {
  const n = Number(v);
  if (!Number.isSafeInteger(n) || n < 1) throw new AppError(`Noto'g'ri qiymat: ${name}`);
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

// Uyga vazifa shu o'quvchiga tegishlimi
const MINE = `(a.user_id=$1 or a.group_id in (select group_id from members where user_id=$1))`;

async function stats(userId: string) {
  const [days, totals, skills, recent] = await Promise.all([
    q(`select d::date::text as day, coalesce(sum(x.seconds),0)::int as seconds
       from generate_series(${TODAY}-6, ${TODAY}, '1 day') d left join activity x on x.day=d::date and x.user_id=$1 group by d order by d`, [userId]),
    q(`select coalesce((select sum(seconds) from activity where user_id=$1),0)::int as seconds,
       count(*) filter (where status<>'in_progress')::int as done,
       coalesce(sum(correct),0)::int as correct, coalesce(sum(total-correct),0)::int as wrong
       from attempts where user_id=$1`, [userId]),
    // Listening va Reading foizda, Writing va Speaking o'qituvchi qo'ygan bandda
    q(`with r as (select t.skill, case when a.total>0 then 100.0*a.correct/a.total else a.band end as v,
         row_number() over (partition by t.skill order by a.submitted_at desc) n
         from attempts a join tests t on t.id=a.test_id where a.user_id=$1 and a.status='graded')
       select skill, count(*)::int as done, avg(v) filter (where n<=3)::real as value, avg(v) filter (where n between 4 and 6)::real as before from r group by skill`, [userId]),
    q(`select a.id, t.title, t.skill, a.status, a.correct, a.total, a.band, a.seconds, a.submitted_at
       from attempts a join tests t on t.id=a.test_id where a.user_id=$1 and a.status<>'in_progress' order by a.submitted_at desc limit 20`, [userId]),
  ]);
  return { days, ...totals[0], skills, recent };
}

/** Kunlik reja: 10 ta so'z va eng ko'p mashq talab qiladigan skilldan bitta test */
async function plan(userId: string, level: string) {
  const [[w], [p], [t]] = await Promise.all([
    q(`select count(*)::int as n from words where user_id=$1 and seen=${TODAY}`, [userId]),
    q(`select count(*)::int as n from attempts where user_id=$1 and assignment_id is null and status<>'in_progress' and (submitted_at at time zone 'Asia/Tashkent')::date=${TODAY}`, [userId]),
    q(`with band as (select t.skill, avg(coalesce(a.correct::real/nullif(a.total,0), a.band/9)) as b from attempts a join tests t on t.id=a.test_id where a.user_id=$1 and a.status='graded' group by t.skill),
         tried as (select test_id, count(*) as n from attempts where user_id=$1 and status<>'in_progress' group by test_id),
         bySkill as (select t.skill, count(*) as n from attempts a join tests t on t.id=a.test_id where a.user_id=$1 and a.status<>'in_progress' group by t.skill)
       select t.id, t.title, t.skill, t.minutes from tests t left join band on band.skill=t.skill left join tried on tried.test_id=t.id left join bySkill s on s.skill=t.skill
       where t.status='published' and t.cefr=$2 and not exists(select 1 from assignments a where a.test_id=t.id and a.due_at>now() and ${MINE})
       order by coalesce(tried.n,0), s.n is not null, band.b nulls last, t.sort limit 1`, [userId, level]),
  ]);
  return { words: Math.min(w.n, WORDS_A_DAY), wordsGoal: WORDS_A_DAY, practiced: p.n > 0, test: t ?? null };
}

/** O'qituvchi uchun: oxirgi ishlar qanday bajarilgani */
async function independence(userId: string) {
  const rows = await q(`select a.id,t.title,t.skill,t.cefr,a.seconds,a.signals,a.answers->>'essay' as essay,a.correct,a.total,a.band,a.submitted_at
    from attempts a join tests t on t.id=a.test_id where a.user_id=$1 and a.status<>'in_progress' order by a.submitted_at desc limit 20`, [userId]);
  const works = rows.flatMap((r) => { const i = assess(r); return i ? [{ ...r, ...i }] : []; });
  const n = (l: string) => works.filter((w) => w.level === l).length;
  const sum = (k: "away" | "awaySec" | "pastes") => works.reduce((x, w) => x + (w.signals[k] ?? 0), 0);
  const [d] = await q(`select count(distinct day)::int as days from activity where user_id=$1 and day>${TODAY}-14 and seconds>=60`, [userId]);
  return { works, total: works.length, ok: n("ok"), check: n("check"), risk: n("risk"), away: sum("away"), awaySec: sum("awaySec"), pastes: sum("pastes"), activeDays: d.days };
}

/** O'quvchi haqida AI uchun ma'lumot. Ism qo'shilmaydi. */
async function studentFacts(id: number) {
  const [u] = await q("select id,level from users where id=$1", [int(id)]);
  need(u);
  const [st, ind, [hw], [w]] = await Promise.all([stats(u.id), independence(u.id),
    q(`select count(*)::int as given, count(*) filter (where x.status is not null and x.status<>'in_progress')::int as done, count(*) filter (where x.submitted_at>a.due_at)::int as late
       from assignments a left join attempts x on x.assignment_id=a.id and x.user_id=$1 where ${MINE}`, [u.id]),
    q("select count(*)::int as seen, count(*) filter (where box>=3)::int as learned from words where user_id=$1", [u.id])]);
  if (!st.done) throw new AppError("O'quvchi hali birorta ish topshirmagan. AI xulosasi uchun ma'lumot kerak.");
  const facts = JSON.stringify({
    level: u.level, secondsPerDayLast7Days: st.days, activeDaysLast14: ind.activeDays, homework: hw, vocabulary: w,
    skills: st.skills.map((s: { skill: string }) => ({ ...s, unit: s.skill === "listening" || s.skill === "reading" ? "percent" : "IELTS band" })),
    recentWorks: ind.works.map((w) => ({ skill: w.skill, level: w.cefr, seconds: w.seconds, correct: w.correct, total: w.total, band: w.band, signs: w.level, reasons: w.reasons, timesLeftApp: w.signals.away ?? 0, secondsAway: w.signals.awaySec ?? 0, pasteAttempts: w.signals.pastes ?? 0 })),
    texts: ind.works.filter((w) => w.essay).slice(0, 3).map((w) => w.essay.slice(0, 1800)),
  });
  return facts;
}

async function writingData(id: number) {
  const [a] = await q("select a.id,a.user_id,a.content,a.answers,a.signals,a.seconds,t.skill,t.cefr from attempts a join tests t on t.id=a.test_id where a.id=$1 and t.skill='writing' and a.status<>'in_progress'", [id]);
  need(a);
  const earlier = await q(`select a.answers->>'essay' as essay from attempts a join tests t on t.id=a.test_id
    where a.user_id=$1 and t.skill='writing' and a.status<>'in_progress' and a.id<>$2 order by a.submitted_at desc limit 2`, [a.user_id, a.id]);
  return {
    content: a.content as TestContent, essay: (a.answers.essay ?? "") as string, cefr: a.cefr as Cefr,
    facts: JSON.stringify({ activeSeconds: a.seconds, ...(a.signals ?? { note: "not recorded" }), signs: assess({ ...a, essay: a.answers.essay })?.reasons ?? [] }),
    earlier: earlier.map((e) => (e.essay ?? "").slice(0, 1800)),
  };
}

const both: Record<string, Action> = {
  async attempt({ id }, { me }) {
    const [a] = await q(`select a.id,a.user_id,a.test_id,a.assignment_id,a.status,a.content,a.answers,a.correct,a.total,a.marks,a.ai_review,
      a.band,a.comment,a.seconds,a.signals,a.submitted_at,t.title,t.skill,t.cefr,t.level,t.minutes,u.name as student,
      (s.id is not null and a.submitted_at>s.due_at) as late,
      (select coalesce(json_agg(question order by question),'[]') from recordings where attempt_id=a.id) as recordings
      from attempts a join tests t on t.id=a.test_id join users u on u.id=a.user_id left join assignments s on s.id=a.assignment_id where a.id=$1`, [int(id)]);
    if (!a || (me.role !== "teacher" && a.user_id !== me.id)) throw new AppError("Topilmadi.", 404);
    if (me.role !== "teacher") {
      if (a.status === "in_progress") a.content = hideAnswers(a.content);
      // AI tahlili va kuzatuv belgilari faqat o'qituvchiga
      a.ai_review = null; a.signals = null;
    } else if (a.status !== "in_progress") a.integrity = assess({ ...a, essay: a.answers.essay });
    return a;
  },
};

const student: Record<string, Action> = {
  async home(_, { me }) {
    const [u] = await q("select target_band,level from users where id=$1", [me.id]);
    const [groups, homework, open, st, today] = await Promise.all([
      q("select g.id,g.name from groups g join members m on m.group_id=g.id where m.user_id=$1 order by g.name", [me.id]),
      q(`select a.id,a.test_id,a.due_at,a.note,t.title,t.skill,t.minutes,x.id as attempt_id,x.status,x.band,x.correct,x.total
         from assignments a join tests t on t.id=a.test_id left join attempts x on x.assignment_id=a.id and x.user_id=$1
         where ${MINE} and (x.id is not null or a.due_at > now()-interval '30 days') order by (x.status is null or x.status='in_progress') desc, a.due_at limit 60`, [me.id]),
      q(`select a.id,a.test_id,t.title,t.skill from attempts a join tests t on t.id=a.test_id
         where a.user_id=$1 and a.status='in_progress' and a.assignment_id is null order by a.last_beat desc limit 3`, [me.id]),
      stats(me.id), plan(me.id, u.level ?? "A1"),
    ]);
    return { me, groups, homework, open, stats: st, plan: today, target: u.target_band, level: u.level };
  },
  async join({ code }, { me }) {
    return { name: need(await joinGroup(me.id, String(code ?? "")), "Bunday kodli guruh yo'q. Kodni qayta tekshiring.") };
  },
  async level({ level }, { me }) {
    await q("update users set level=$2 where id=$1", [me.id, needLevel(level)]);
    return {};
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
    const [rows, units, [u]] = await Promise.all([
      q(`select word,box,due<=${TODAY} as due from words where user_id=$1 order by due, box`, [me.id]), allUnits().then((l) => l.filter((x) => !x.hidden)),
      q("select sprint_best,level from users where id=$1", [me.id])]);
    const own: Cefr = u.level ?? "A1", level = isLevel(want) ? want : own;
    const box = new Map(rows.map((r) => [r.word, r.box])), dueSet = new Set(rows.filter((r) => r.due).map((r) => r.word));
    const pool = new Map(units.flatMap((x) => x.words.map((w) => [w.word, { ...w, level: x.level }] as const)));
    const mine = units.filter((x) => x.level === level);
    const one = unit ? need(units.find((x) => x.id === unit), "Unit topilmadi.") : null;
    const from = one ? one.words : mine.flatMap((x) => x.words);
    const names = [...new Set(from.map((w) => w.word))];
    // Avval takrorlash vaqti kelganlar, keyin yangilari. Tanlangan unit tugagan bo'lsa, eng kam yodlanganlari.
    const due = one ? names.filter((w) => dueSet.has(w)) : rows.filter((r) => r.due && pool.has(r.word)).map((r) => r.word);
    let today = [...due, ...names.filter((w) => !box.has(w))];
    if (one && !today.length) today = [...names].sort((x, y) => box.get(x) - box.get(y));
    return {
      level, best: u.sprint_best, learned: rows.filter((r) => r.box >= 3).length,
      units: mine.map((x) => ({ id: x.id, title: x.title, count: x.words.length, seen: x.words.filter((w) => box.has(w.word)).length, learned: x.words.filter((w) => box.get(w.word) >= 3).length })),
      session: today.slice(0, WORDS_A_DAY).map((w) => ({ ...pool.get(w)!, box: box.get(w) ?? null })),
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
  async sprint({ score }, { me }) {
    const s = Math.max(0, Math.min(200, Math.floor(Number(score) || 0)));
    return (await q("update users set sprint_best=greatest(sprint_best,$2) where id=$1 returning sprint_best as best", [me.id, s]))[0];
  },
  async tests(_, { me }) {
    return q(`select t.id,t.title,t.skill,t.cefr,t.level,t.minutes,t.source,coalesce(jsonb_array_length(t.content->'questions'),0) as questions,
      (select max(band) from attempts where test_id=t.id and user_id=$1 and status='graded') as best,
      (select max(round(100.0*correct/total))::int from attempts where test_id=t.id and user_id=$1 and total>0) as percent,
      (select count(*)::int from attempts where test_id=t.id and user_id=$1 and status<>'in_progress') as tries
      from tests t where t.status='published' order by t.source<>'seed' desc, t.sort, t.created_at desc`, [me.id]);
  },
  async start({ testId, assignmentId }, { me }) {
    const aid = assignmentId ? int(assignmentId) : null;
    if (aid) need((await q(`select 1 from assignments a where ${MINE} and a.id=$2 and a.test_id=$3`, [me.id, aid, testId]))[0]);
    else {
      const [hw] = await q(`select 1 from assignments a where ${MINE} and a.test_id=$2 and a.due_at > now()
        and not exists(select 1 from attempts x where x.assignment_id=a.id and x.user_id=$1 and x.status<>'in_progress')`, [me.id, testId]);
      if (hw) throw new AppError("Bu test sizga uyga vazifa qilib berilgan. Uni bosh sahifadan boshlang.");
    }
    const [t] = await q("select id,content from tests where id=$1 and (status='published' or $2::int is not null)", [testId, aid]);
    need(t);
    await q("insert into attempts(user_id,test_id,assignment_id,content,signals) values($1,$2,$3,$4,jsonb_build_object('v',1)) on conflict do nothing", [me.id, t.id, aid, JSON.stringify(t.content)]);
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
      const { rows: [a] } = await c.query(`select a.id,a.signals,t.skill,extract(epoch from now()-a.last_beat)::float as gap from attempts a join tests t on t.id=a.test_id
        where a.id=$1 and a.user_id=$2 and a.status='in_progress' for update of a`, [int(id), me.id]);
      if (!a) throw new AppError("Bu test allaqachon topshirilgan.", 409);
      // Vaqtni server hisoblaydi: o'quvchi haqiqatda o'tgan vaqtdan ko'pini yoza olmaydi
      const add = Math.floor(Math.max(0, Math.min(Number(active) || 0, a.gap + 1, 40)));
      await c.query("update attempts set answers=$2, seconds=seconds+$3, signals=$4, last_beat=now() where id=$1",
        [a.id, JSON.stringify(clean), add, a.signals ? JSON.stringify(addSignals(a.signals, signals)) : null]);
      if (add) await c.query(`insert into activity values($1,${TODAY},$2,$3) on conflict(user_id,day,skill) do update set seconds=activity.seconds+$3`, [me.id, a.skill, add]);
      return {};
    });
  },
  async submit({ id }, { me, url }) {
    const res = await tx(async (c) => {
      const { rows: [a] } = await c.query(`select a.id,a.content,a.answers,t.skill,t.cefr,t.title from attempts a join tests t on t.id=a.test_id
        where a.id=$1 and a.user_id=$2 and a.status='in_progress' for update of a`, [int(id), me.id]);
      if (!a) throw new AppError("Bu test allaqachon topshirilgan.", 409);
      if (a.skill === "listening" || a.skill === "reading") {
        const g = gradeAnswers(a.content.questions ?? [], a.answers);
        await c.query("update attempts set status='graded',marks=$2,correct=$3,total=$4,band=$5,submitted_at=now() where id=$1",
          [a.id, JSON.stringify(g.marks), g.correct, g.total, estimateBand(g.correct, g.total, a.cefr)]);
        return { ...a, auto: true };
      }
      if (a.skill === "writing" && !String(a.answers.essay ?? "").trim()) throw new AppError("Avval matn yozing.");
      if (a.skill === "speaking" && !(await c.query("select 1 from recordings where attempt_id=$1 limit 1", [a.id])).rowCount)
        throw new AppError("Avval kamida bitta javobni ovozda yozing.");
      await c.query("update attempts set status='submitted',submitted_at=now() where id=$1", [a.id]);
      return { ...a, auto: false };
    });
    if (!res.auto) after(async () => {
      const { teacherIds } = await import("./auth");
      await notifyAll(teacherIds(), `📝 ${me.name} "${res.title}" ishini topshirdi. Tekshirishingiz kerak.`, url);
    });
    return { id: res.id };
  },
};

const teacher: Record<string, Action> = {
  async home(_, { me, url }) {
    const [bot, ai, groups, queue, homework] = await Promise.all([
      ensureBot(url), aiStatus(),
      q(`select g.id,g.name,g.code,count(m.user_id)::int as students from groups g left join members m on m.group_id=g.id group by g.id order by g.name`),
      teacher.queue({}, { me, url }),
      q(`select a.id,a.due_at,t.title,t.skill,coalesce(g.name,u.name) as target,
         case when a.user_id is not null then 1 else (select count(*)::int from members where group_id=a.group_id) end as total,
         (select count(*)::int from attempts where assignment_id=a.id and status<>'in_progress') as done
         from assignments a join tests t on t.id=a.test_id left join groups g on g.id=a.group_id left join users u on u.id=a.user_id
         where a.due_at > now()-interval '14 days' order by a.due_at desc limit 40`),
    ]);
    return { me, bot, ai, groups, queue, homework };
  },
  async queue() {
    const rows = await q(`select a.id,t.title,t.skill,t.cefr,u.name as student,a.submitted_at,a.seconds,a.signals,a.answers->>'essay' as essay
      from attempts a join tests t on t.id=a.test_id join users u on u.id=a.user_id where a.status='submitted' order by a.submitted_at limit 100`);
    return rows.map(({ signals, essay, ...r }) => ({ ...r, integrity: assess({ ...r, signals, essay } as Parameters<typeof assess>[0]) }));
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
    const students = await q(`select u.id,u.name,u.level,u.last_seen,
      coalesce((select sum(seconds) from activity where user_id=u.id and day>${TODAY}-7),0)::int as week_seconds,
      (select count(*)::int from assignments a where a.group_id=$1 or a.user_id=u.id) as given,
      (select count(*)::int from attempts x join assignments a on a.id=x.assignment_id where x.user_id=u.id and x.status<>'in_progress' and (a.group_id=$1 or a.user_id=u.id)) as done
      from members m join users u on u.id=m.user_id where m.group_id=$1 order by u.name`, [g.id]);
    return { ...g, students };
  },
  async memberRemove({ groupId, userId }) { await q("delete from members where group_id=$1 and user_id=$2", [int(groupId), int(userId)]); return {}; },
  async student({ id }) {
    const [u] = await q("select id,name,username,target_band,level,ai_report,last_seen from users where id=$1", [int(id)]);
    need(u);
    const [st, ind, [w]] = await Promise.all([stats(u.id), independence(u.id),
      q("select count(*)::int as seen, count(*) filter (where box>=3)::int as learned from words where user_id=$1", [u.id])]);
    return { ...u, words: w, ai: (await aiStatus()).ready, stats: st, independence: { ...ind, works: ind.works.filter((w) => w.level !== "ok").map(({ id: wid, title, skill, level, reasons }) => ({ id: wid, title, skill, level, reasons })) } };
  },
  async studentLevel({ id, level }) { await q("update users set level=$2 where id=$1", [int(id), needLevel(level)]); return {}; },
  /** AI o'quvchining hamma ma'lumotini ko'rib, o'qituvchiga xulosa yozadi */
  async aiStudent({ id }) {
    const report = { ...(await reportStudent(await studentFacts(int(id)))), at: new Date().toISOString() };
    await q("update users set ai_report=$2 where id=$1", [int(id), JSON.stringify(report)]);
    return report;
  },
  /** Kalitsiz yo'l: o'qituvchi shu matnni bepul ChatGPT'ga o'zi qo'yadi */
  async studentPrompt({ id }) { return { text: freeReport(await studentFacts(int(id))) }; },
  async attemptPrompt({ id }) { return { text: freeWriting(await writingData(int(id))) }; },
  async tests() {
    return q(`select id,title,skill,cefr,level,minutes,source,status,coalesce(jsonb_array_length(content->'questions'),0) as questions
      from tests order by (status='draft') desc, source<>'seed' desc, sort, created_at desc`);
  },
  async test({ id }) { return need((await q("select id,title,skill,cefr,level,minutes,source,status,content from tests where id=$1", [id]))[0]); },
  async testSave({ id, title, skill, cefr, minutes, content, publish }) {
    const sk = isSkill(skill), lv = needLevel(cefr);
    if (id) {
      const [old] = await q("select source,skill from tests where id=$1", [id]);
      if (need(old).source === "seed") throw new AppError("Tayyor testni o'zgartirib bo'lmaydi.");
      if (old.skill !== sk) throw new AppError("Test skillini o'zgartirib bo'lmaydi.");
    }
    const mins = Math.min(180, Math.max(1, Math.round(Number(minutes)) || 15));
    const tid = id ?? `t-${randomUUID()}`;
    await q(`insert into tests(id,title,skill,cefr,minutes,source,status,content) values($1,$2,$3,$4,$5,'own',$6,$7)
      on conflict(id) do update set title=$2,cefr=$4,minutes=$5,status=case when tests.status='hidden' then 'hidden' else $6 end,content=$7`,
      [tid, name(title, 200), sk, lv, mins, publish ? "published" : "draft", JSON.stringify(cleanContent(sk, content ?? {}, !!publish))]);
    return { id: tid };
  },
  /** Tayyor testdan tahrirlanadigan nusxa */
  async testCopy({ id }) {
    const nid = `t-${randomUUID()}`;
    const r = await q(`insert into tests(id,title,skill,cefr,level,minutes,source,status,content)
      select $2,left(title,190)||' (nusxa)',skill,cefr,level,minutes,'own','draft',content from tests where id=$1 returning id`, [id, nid]);
    return need(r[0]);
  },
  /** Yashirilgan test o'quvchiga ko'rinmaydi, natijalari saqlanadi */
  async testHide({ id, hide }) {
    await q("update tests set status=$2 where id=$1 and status in ('published','hidden')", [id, hide ? "hidden" : "published"]);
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
  /** O'z uniti o'chadi, tayyor unit esa asl holiga qaytadi */
  async unitDelete({ id }) { await q("delete from units where id=$1", [String(id)]); return {}; },
  async unitHide({ id, hide }) { await hideUnit(String(id), !!hide); return {}; },
  async aiWords({ text, level }) {
    const body = typeof text === "string" ? text.trim().slice(0, 5000) : "";
    if (body.length < 2) throw new AppError("Mavzuni yoki so'zlarni yozing.");
    return { text: await makeWords(body, needLevel(level)) };
  },
  async testDelete({ id }) {
    const [x] = await q("select 1 from attempts where test_id=$1 limit 1", [id]);
    if (x) throw new AppError("Bu testni o'quvchilar ishlagan. O'chirilsa, natijalari ham yo'qoladi, shuning uchun o'chirib bo'lmaydi. O'rniga uni o'quvchilardan yashiring.");
    await q("delete from tests where id=$1 and source<>'seed'", [id]);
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
    const [t] = await q("select title from tests where id=$1 and status='published'", [testId]);
    need(t, "Avval testni tasdiqlang.");
    if (!!groupId === !!userId) throw new AppError("Guruh yoki o'quvchini tanlang.");
    const [a] = await q("insert into assignments(test_id,group_id,user_id,due_at,note) values($1,$2,$3,$4,$5) returning id,group_id,user_id",
      [testId, groupId ? int(groupId) : null, userId ? int(userId) : null, due, text]);
    after(async () => notifyAll(await recipients(a), `📚 Yangi uyga vazifa: ${t.title}\nMuddati: ${fmtDate(due)}${steps.length > 1 ? `\n\nVazifada ${steps.length} ta ish bor:\n${steps.map((x, i) => `${i + 1}. ${x}`).join("\n")}` : text && `\n\n${text}`}`, url));
    return { id: a.id };
  },
  async assignment({ id }) {
    const [a] = await q(`select a.id,a.group_id,a.user_id,a.due_at,a.note,t.title,t.skill,coalesce(g.name,u.name) as target
      from assignments a join tests t on t.id=a.test_id left join groups g on g.id=a.group_id left join users u on u.id=a.user_id where a.id=$1`, [int(id)]);
    need(a);
    const rows = await q(`select u.id,u.name,x.id as attempt_id,x.status,x.band,x.correct,x.total,x.signals,x.answers->>'essay' as essay,coalesce(x.seconds,0) as seconds,(x.submitted_at>$2) as late
      from users u left join attempts x on x.user_id=u.id and x.assignment_id=$1
      where u.id=$4 or u.id in (select user_id from members where group_id=$3) or x.id is not null order by u.name`, [a.id, a.due_at, a.group_id, a.user_id]);
    return { ...a, students: rows.map(({ signals, essay, ...r }) => ({ ...r,
      integrity: r.status && r.status !== "in_progress" ? assess({ ...r, skill: a.skill, signals, essay } as Parameters<typeof assess>[0]) : null })) };
  },
  async assignmentDelete({ id }) {
    // Topshirilgan ishlar natijasi qoladi, boshlanmay qolganlari o'chadi
    await q("delete from attempts where assignment_id=$1 and status='in_progress'", [int(id)]);
    await q("delete from assignments where id=$1", [int(id)]);
    return {};
  },
  async cleanList() {
    const [homework, units, tests, soon] = await Promise.all([
      q(`select a.id,a.due_at,t.title,coalesce(g.name,u.name) as target,
         case when a.user_id is not null then 1 else (select count(*)::int from members where group_id=a.group_id) end as total,
         (select count(*)::int from attempts where assignment_id=a.id and status<>'in_progress') as done
         from assignments a join tests t on t.id=a.test_id left join groups g on g.id=a.group_id left join users u on u.id=a.user_id order by a.due_at limit 300`),
      allUnits(),
      q(`select id,title,cefr,skill,source from tests where status<>'hidden' order by source='seed', sort, created_at`), soonPurged()]);
    return { homework, tests, soon, units: units.filter((u) => !u.hidden).sort((a, b) => Number(b.own) - Number(a.own)).map(({ words, ...u }) => ({ ...u, count: words.length })) };
  },
  /** Belgilanganlarni o'chiradi. Tayyor yoki o'quvchi ishlagan narsa o'chmaydi, yashiriladi. */
  async clean({ kind, ids }, ctx) {
    if (!Array.isArray(ids) || !ids.length || ids.length > 300) throw new AppError("O'chiriladigan narsani belgilang.");
    let deleted = 0, hidden = 0;
    if (kind === "homework") for (const id of ids) { await teacher.assignmentDelete({ id }, ctx); deleted++; }
    else if (kind === "units") for (const id of ids.map(String)) {
      if (isBuiltIn(id)) { await hideUnit(id, true); hidden++; } else { await teacher.unitDelete({ id }, ctx); deleted++; }
    } else if (kind === "tests") {
      const list = ids.map(String);
      deleted = (await q("delete from tests t where id=any($1) and source<>'seed' and not exists(select 1 from attempts where test_id=t.id) returning id", [list])).length;
      hidden = (await q("update tests set status='hidden' where id=any($1) and status='published' returning id", [list])).length;
    } else throw new AppError("Noto'g'ri bo'lim.");
    return { deleted, hidden };
  },
  async aiReview({ id }) {
    const [a] = await q("select a.id,a.content,t.skill from attempts a join tests t on t.id=a.test_id where a.id=$1 and a.status<>'in_progress'", [int(id)]);
    need(a);
    let r;
    if (a.skill === "writing") r = await reviewWriting(await writingData(a.id));
    else if (a.skill === "speaking") {
      const recs = await q("select question,mime,data from recordings where attempt_id=$1 order by question", [a.id]);
      if (!recs.length) throw new AppError("Ovozli javoblar saqlash muddati tugab, o'chirilgan.");
      r = await reviewSpeaking(a.content, recs);
    } else throw new AppError("Bu test avtomatik tekshirilgan.");
    await q("update attempts set ai_review=$2 where id=$1", [a.id, JSON.stringify(r)]);
    return r;
  },
  async grade({ id, band, comment }, { url }) {
    if (!validBand(band)) throw new AppError("Bahoni tanlang.");
    const [a] = await q(`update attempts a set band=$2,comment=$3,status='graded' from tests t
      where a.id=$1 and t.id=a.test_id and t.skill in ('writing','speaking') and a.status<>'in_progress' returning a.user_id,t.title`,
      [int(id), band, String(comment ?? "").trim().slice(0, 4000)]);
    need(a);
    after(() => notifyAll([a.user_id], `✅ "${a.title}" tekshirildi. Bahoingiz: ${band.toFixed(1)}`, url));
    return {};
  },
};

export async function run(action: string, input: In, ctx: Ctx) {
  const own = ctx.me.role === "teacher" ? teacher : student;
  const fn = Object.hasOwn(own, action) ? own[action] : Object.hasOwn(both, action) ? both[action] : null;
  if (!fn) throw new AppError("Bu amal sizga ruxsat etilmagan.", 403);
  return fn(input, ctx);
}
