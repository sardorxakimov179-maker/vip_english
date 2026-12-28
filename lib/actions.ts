import { after } from "next/server";
import { randomUUID } from "node:crypto";
import wordList from "../content/words.json";
import { aiStatus, makeTest, reviewSpeaking, reviewWriting } from "./ai";
import type { Me } from "./auth";
import { ensureBot, fmtDate, joinGroup, newCode, notifyAll, recipients } from "./bot";
import { AppError, q, tx } from "./db";
import { estimateBand, gradeAnswers, validBand } from "./grade";
import type { Skill, TestContent } from "./types";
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
    q(`with r as (select t.skill, a.band, a.correct, a.total,
         row_number() over (partition by t.skill order by a.submitted_at desc) n
         from attempts a join tests t on t.id=a.test_id where a.user_id=$1 and a.status='graded' and a.band is not null)
       select skill, count(*)::int as done, sum(correct)::int as correct, sum(total)::int as total,
         avg(band) filter (where n<=3)::real as band, avg(band) filter (where n between 4 and 6)::real as before from r group by skill`, [userId]),
    q(`select a.id, t.title, t.skill, a.status, a.correct, a.total, a.band, a.seconds, a.submitted_at
       from attempts a join tests t on t.id=a.test_id where a.user_id=$1 and a.status<>'in_progress' order by a.submitted_at desc limit 20`, [userId]),
  ]);
  return { days, ...totals[0], skills, recent };
}

/** Kunlik reja: 10 ta so'z va eng ko'p mashq talab qiladigan skilldan bitta test */
async function plan(userId: string) {
  const [[w], [p], [t]] = await Promise.all([
    q(`select count(*)::int as n from words where user_id=$1 and seen=${TODAY}`, [userId]),
    q(`select count(*)::int as n from attempts where user_id=$1 and assignment_id is null and status<>'in_progress' and (submitted_at at time zone 'Asia/Tashkent')::date=${TODAY}`, [userId]),
    q(`with band as (select t.skill, avg(a.band) as b from attempts a join tests t on t.id=a.test_id where a.user_id=$1 and a.status='graded' group by t.skill),
         tried as (select test_id, count(*) as n from attempts where user_id=$1 and status<>'in_progress' group by test_id),
         bySkill as (select t.skill, count(*) as n from attempts a join tests t on t.id=a.test_id where a.user_id=$1 and a.status<>'in_progress' group by t.skill)
       select t.id, t.title, t.skill, t.minutes from tests t left join band on band.skill=t.skill left join tried on tried.test_id=t.id left join bySkill s on s.skill=t.skill
       where t.status='published' and not exists(select 1 from assignments a where a.test_id=t.id and a.due_at>now() and ${MINE})
       order by coalesce(tried.n,0), s.n is not null, band.b nulls last, t.sort limit 1`, [userId]),
  ]);
  return { words: Math.min(w.n, WORDS_A_DAY), wordsGoal: WORDS_A_DAY, practiced: p.n > 0, test: t ?? null };
}

const both: Record<string, Action> = {
  async attempt({ id }, { me }) {
    const [a] = await q(`select a.id,a.user_id,a.test_id,a.assignment_id,a.status,a.content,a.answers,a.correct,a.total,a.marks,a.ai_review,
      a.band,a.comment,a.seconds,a.submitted_at,t.title,t.skill,t.level,t.minutes,u.name as student,
      (s.id is not null and a.submitted_at>s.due_at) as late, coalesce(s.allow_ai,true) as allow_ai,
      (select coalesce(json_agg(question order by question),'[]') from recordings where attempt_id=a.id) as recordings
      from attempts a join tests t on t.id=a.test_id join users u on u.id=a.user_id left join assignments s on s.id=a.assignment_id where a.id=$1`, [int(id)]);
    if (!a || (me.role !== "teacher" && a.user_id !== me.id)) throw new AppError("Topilmadi.", 404);
    if (me.role !== "teacher") {
      if (a.status === "in_progress") a.content = hideAnswers(a.content);
      if (a.status !== "graded") a.ai_review = null;
    }
    return a;
  },
};

const student: Record<string, Action> = {
  async home(_, { me }) {
    const [groups, homework, open, st, today] = await Promise.all([
      q("select g.id,g.name from groups g join members m on m.group_id=g.id where m.user_id=$1 order by g.name", [me.id]),
      q(`select a.id,a.test_id,a.due_at,a.note,t.title,t.skill,t.minutes,x.id as attempt_id,x.status,x.band,x.correct,x.total
         from assignments a join tests t on t.id=a.test_id left join attempts x on x.assignment_id=a.id and x.user_id=$1
         where ${MINE} and (x.id is not null or a.due_at > now()-interval '30 days') order by (x.status is null or x.status='in_progress') desc, a.due_at limit 60`, [me.id]),
      q(`select a.id,a.test_id,t.title,t.skill from attempts a join tests t on t.id=a.test_id
         where a.user_id=$1 and a.status='in_progress' and a.assignment_id is null order by a.last_beat desc limit 3`, [me.id]),
      stats(me.id), plan(me.id),
    ]);
    const [u] = await q("select target_band from users where id=$1", [me.id]);
    return { me, groups, homework, open, stats: st, plan: today, target: u.target_band };
  },
  async join({ code }, { me }) {
    return { name: need(await joinGroup(me.id, String(code ?? "")), "Bunday kodli guruh yo'q. Kodni qayta tekshiring.") };
  },
  async target({ band }, { me }) {
    if (!validBand(band)) throw new AppError("Band 0 dan 9 gacha bo'lishi kerak.");
    await q("update users set target_band=$2 where id=$1", [me.id, band]);
    return {};
  },
  async words(_, { me }) {
    const rows = await q(`select word,box,due<=${TODAY} as due from words where user_id=$1 order by due, box`, [me.id]);
    const known = new Set(rows.map((r) => r.word)), all = new Map(wordList.map((w) => [w.word, w]));
    const due = rows.filter((r) => r.due && all.has(r.word)).map((r) => r.word);
    const fresh = wordList.filter((w) => !known.has(w.word)).map((w) => w.word);
    const [u] = await q("select sprint_best from users where id=$1", [me.id]);
    return { all: wordList, today: [...due, ...fresh].slice(0, WORDS_A_DAY), learned: rows.filter((r) => r.box >= 3).length, best: u.sprint_best };
  },
  async wordsDone({ results, seconds }, { me }) {
    const all = new Set(wordList.map((w) => w.word));
    const list = (Array.isArray(results) ? results : []).filter((r) => all.has(r?.word)).slice(0, WORDS_A_DAY);
    for (const r of list) {
      const [old] = await q("select box from words where user_id=$1 and word=$2", [me.id, r.word]);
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
    return q(`select t.id,t.title,t.skill,t.level,t.minutes,t.source,coalesce(jsonb_array_length(t.content->'questions'),0) as questions,
      (select max(band) from attempts where test_id=t.id and user_id=$1 and status='graded') as best,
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
    await q("insert into attempts(user_id,test_id,assignment_id,content) values($1,$2,$3,$4) on conflict do nothing", [me.id, t.id, aid, JSON.stringify(t.content)]);
    const [a] = await q(`select id,status from attempts where user_id=$1 and test_id=$2 and assignment_id is not distinct from $3
      order by (status='in_progress') desc, id desc limit 1`, [me.id, t.id, aid]);
    // Tanaffusdagi vaqt darsga qo'shilmasin
    await q("update attempts set last_beat=now() where id=$1 and status='in_progress'", [a.id]);
    return a;
  },
  async save({ id, answers, active }, { me }) {
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(answers ?? {}).slice(0, 80))
      if (/^\d{1,2}$|^essay$/.test(k) && typeof v === "string") clean[k] = v.slice(0, 20000);
    return tx(async (c) => {
      const { rows: [a] } = await c.query(`select a.id,t.skill,extract(epoch from now()-a.last_beat)::float as gap from attempts a join tests t on t.id=a.test_id
        where a.id=$1 and a.user_id=$2 and a.status='in_progress' for update of a`, [int(id), me.id]);
      if (!a) throw new AppError("Bu test allaqachon topshirilgan.", 409);
      // Vaqtni server hisoblaydi: o'quvchi haqiqatda o'tgan vaqtdan ko'pini yoza olmaydi
      const add = Math.floor(Math.max(0, Math.min(Number(active) || 0, a.gap + 1, 40)));
      await c.query("update attempts set answers=$2, seconds=seconds+$3, last_beat=now() where id=$1", [a.id, JSON.stringify(clean), add]);
      if (add) await c.query(`insert into activity values($1,${TODAY},$2,$3) on conflict(user_id,day,skill) do update set seconds=activity.seconds+$3`, [me.id, a.skill, add]);
      return {};
    });
  },
  async submit({ id }, { me, url }) {
    const res = await tx(async (c) => {
      const { rows: [a] } = await c.query(`select a.id,a.content,a.answers,t.skill,t.title from attempts a join tests t on t.id=a.test_id
        where a.id=$1 and a.user_id=$2 and a.status='in_progress' for update of a`, [int(id), me.id]);
      if (!a) throw new AppError("Bu test allaqachon topshirilgan.", 409);
      if (a.skill === "listening" || a.skill === "reading") {
        const g = gradeAnswers(a.content.questions ?? [], a.answers);
        await c.query("update attempts set status='graded',marks=$2,correct=$3,total=$4,band=$5,submitted_at=now() where id=$1",
          [a.id, JSON.stringify(g.marks), g.correct, g.total, estimateBand(g.correct, g.total)]);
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
    return q(`select a.id,t.title,t.skill,u.name as student,a.submitted_at,(a.ai_review is not null) as reviewed
      from attempts a join tests t on t.id=a.test_id join users u on u.id=a.user_id where a.status='submitted' order by a.submitted_at limit 100`);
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
    const students = await q(`select u.id,u.name,u.last_seen,
      coalesce((select sum(seconds) from activity where user_id=u.id and day>${TODAY}-7),0)::int as week_seconds,
      (select count(*)::int from assignments a where a.group_id=$1 or a.user_id=u.id) as given,
      (select count(*)::int from attempts x join assignments a on a.id=x.assignment_id where x.user_id=u.id and x.status<>'in_progress' and (a.group_id=$1 or a.user_id=u.id)) as done
      from members m join users u on u.id=m.user_id where m.group_id=$1 order by u.name`, [g.id]);
    return { ...g, students };
  },
  async memberRemove({ groupId, userId }) { await q("delete from members where group_id=$1 and user_id=$2", [int(groupId), int(userId)]); return {}; },
  async student({ id }) {
    const [u] = await q("select id,name,username,target_band,last_seen from users where id=$1", [int(id)]);
    return { ...need(u), stats: await stats(u.id) };
  },
  async tests() {
    return q(`select id,title,skill,level,minutes,source,status,coalesce(jsonb_array_length(content->'questions'),0) as questions
      from tests order by (status='draft') desc, source<>'seed' desc, sort, created_at desc`);
  },
  async test({ id }) { return need((await q("select id,title,skill,level,minutes,source,status,content from tests where id=$1", [id]))[0]); },
  async testSave({ id, title, skill, level, minutes, content, publish }) {
    const sk = isSkill(skill);
    if (id) {
      const [old] = await q("select source,skill from tests where id=$1", [id]);
      if (need(old).source === "seed") throw new AppError("Tayyor testni o'zgartirib bo'lmaydi.");
      if (old.skill !== sk) throw new AppError("Test skillini o'zgartirib bo'lmaydi.");
    }
    const mins = Math.min(180, Math.max(1, Math.round(Number(minutes)) || 15));
    const tid = id ?? `t-${randomUUID()}`;
    await q(`insert into tests(id,title,skill,level,minutes,source,status,content) values($1,$2,$3,$4,$5,'own',$6,$7)
      on conflict(id) do update set title=$2,level=$4,minutes=$5,status=$6,content=$7`,
      [tid, name(title, 200), sk, String(level ?? "").slice(0, 60), mins, publish ? "published" : "draft", JSON.stringify(cleanContent(sk, content ?? {}, !!publish))]);
    return { id: tid };
  },
  async testDelete({ id }) {
    const [x] = await q("select 1 from attempts where test_id=$1 limit 1", [id]);
    if (x) throw new AppError("Bu testni o'quvchilar ishlagan. O'chirilsa, natijalari ham yo'qoladi, shuning uchun o'chirib bo'lmaydi.");
    await q("delete from tests where id=$1 and source<>'seed'", [id]);
    return {};
  },
  async aiTest({ skill, mode, text, level, studentId }) {
    const sk = isSkill(skill);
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
    const t = await makeTest({ skill: sk, mode, text: body, level: String(level || "B1-B2").slice(0, 40) });
    const id = `t-${randomUUID()}`;
    await q("insert into tests(id,title,skill,level,minutes,source,status,content) values($1,$2,$3,$4,$5,'ai','draft',$6)",
      [id, (t.title || "AI test").slice(0, 200), sk, t.level.slice(0, 60), t.minutes, JSON.stringify(cleanContent(sk, t.content as TestContent, false))]);
    return { id };
  },
  async assign({ testId, groupId, userId, dueAt, note, allowAi }, { url }) {
    const due = new Date(dueAt);
    if (!(due.getTime() > Date.now())) throw new AppError("Muddat kelajakdagi vaqt bo'lishi kerak.");
    const [t] = await q("select title from tests where id=$1 and status='published'", [testId]);
    need(t, "Avval testni tasdiqlang.");
    if (!!groupId === !!userId) throw new AppError("Guruh yoki o'quvchini tanlang.");
    const [a] = await q("insert into assignments(test_id,group_id,user_id,due_at,note,allow_ai) values($1,$2,$3,$4,$5,$6) returning id,group_id,user_id",
      [testId, groupId ? int(groupId) : null, userId ? int(userId) : null, due, String(note ?? "").trim().slice(0, 1000), !!allowAi]);
    after(async () => notifyAll(await recipients(a), `📚 Yangi uyga vazifa: ${t.title}\nMuddati: ${fmtDate(due)}`, url));
    return { id: a.id };
  },
  async assignment({ id }) {
    const [a] = await q(`select a.id,a.group_id,a.user_id,a.due_at,a.note,a.allow_ai,t.title,t.skill,coalesce(g.name,u.name) as target
      from assignments a join tests t on t.id=a.test_id left join groups g on g.id=a.group_id left join users u on u.id=a.user_id where a.id=$1`, [int(id)]);
    need(a);
    const students = await q(`select u.id,u.name,x.id as attempt_id,x.status,x.band,x.correct,x.total,coalesce(x.seconds,0) as seconds,(x.submitted_at>$2) as late
      from users u left join attempts x on x.user_id=u.id and x.assignment_id=$1
      where u.id=$4 or u.id in (select user_id from members where group_id=$3) or x.id is not null order by u.name`, [a.id, a.due_at, a.group_id, a.user_id]);
    return { ...a, students };
  },
  async assignmentAi({ id, allow }) { await q("update assignments set allow_ai=$2 where id=$1", [int(id), !!allow]); return {}; },
  async assignmentDelete({ id }) {
    // Topshirilgan ishlar natijasi qoladi, boshlanmay qolganlari o'chadi
    await q("delete from attempts where assignment_id=$1 and status='in_progress'", [int(id)]);
    await q("delete from assignments where id=$1", [int(id)]);
    return {};
  },
  async aiReview({ id }) {
    const [a] = await q("select a.id,a.content,a.answers,t.skill from attempts a join tests t on t.id=a.test_id where a.id=$1 and a.status<>'in_progress'", [int(id)]);
    need(a);
    let r;
    if (a.skill === "writing") r = await reviewWriting(a.content, a.answers.essay ?? "");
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
