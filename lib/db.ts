import { Pool, type PoolClient } from "pg";
import { createHash } from "node:crypto";
import { say, type Vars } from "./i18n";
import { COURSE_ID } from "./course-id";
import { seedTests } from "./seeds";

const g = globalThis as unknown as { vipPool?: Pool; vipReady?: Promise<void> };

function pool() {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) throw new AppError("Baza ulanmagan. Vercel'da DATABASE_URL kerak.", 503);
  if (!g.vipPool) {
    g.vipPool = new Pool({ connectionString: url, max: 5, idleTimeoutMillis: 10000 });
    // Baza uxlaganda bo'sh turgan ulanish uziladi. Bu xato ushlanmasa, butun server to'xtab qoladi.
    g.vipPool.on("error", () => {});
    g.vipPool.on("connect", (c) => { c.on("error", (e) => console.error("Baza ulanishi uzildi:", e.message)); });
  }
  return g.vipPool;
}

/** Foydalanuvchiga ko'rinadigan xato. Matni o'zbekcha, ekranda tanlangan tilga o'giriladi. */
export class AppError extends Error {
  constructor(public key: string, public status = 400, public vars?: Vars) { super(say("uz", key, vars)); }
}

const SCHEMA = `
create table if not exists meta(key text primary key, value text not null);
create table if not exists users(
  id bigint primary key, name text not null, username text, target_band real,
  created_at timestamptz not null default now(), last_seen timestamptz not null default now());
create table if not exists groups(
  id serial primary key, name text not null, code text not null unique, created_at timestamptz not null default now());
create table if not exists members(
  group_id int not null references groups(id) on delete cascade,
  user_id bigint not null references users(id) on delete cascade,
  primary key(group_id, user_id));
create table if not exists tests(
  id text primary key, title text not null, skill text not null, level text not null default '',
  minutes int not null default 15, source text not null, status text not null,
  content jsonb not null, sort int not null default 0, created_at timestamptz not null default now());
create table if not exists assignments(
  id serial primary key, test_id text not null references tests(id) on delete cascade,
  group_id int references groups(id) on delete cascade,
  user_id bigint references users(id) on delete cascade,
  due_at timestamptz not null, note text not null default '', allow_ai boolean not null default false,
  reminded boolean not null default false, created_at timestamptz not null default now(),
  check ((group_id is null) <> (user_id is null)));
create table if not exists attempts(
  id serial primary key, user_id bigint not null references users(id) on delete cascade,
  test_id text not null references tests(id) on delete cascade,
  assignment_id int references assignments(id) on delete set null,
  status text not null default 'in_progress', content jsonb not null, answers jsonb not null default '{}',
  correct int, total int, marks jsonb, ai_review jsonb, band real, comment text,
  seconds int not null default 0, last_beat timestamptz not null default now(),
  started_at timestamptz not null default now(), submitted_at timestamptz);
create unique index if not exists attempts_open on attempts(user_id, test_id, coalesce(assignment_id, 0)) where status = 'in_progress';
create index if not exists attempts_user on attempts(user_id, test_id);
create unique index if not exists attempts_homework on attempts(user_id, assignment_id) where assignment_id is not null;
create table if not exists recordings(
  attempt_id int not null references attempts(id) on delete cascade, question int not null,
  mime text not null, data bytea not null, created_at timestamptz not null default now(),
  primary key(attempt_id, question));
create table if not exists audio(test_id text primary key references tests(id) on delete cascade, mime text not null, data bytea not null);
create table if not exists activity(
  user_id bigint not null references users(id) on delete cascade, day date not null, skill text not null,
  seconds int not null default 0, primary key(user_id, day, skill));
create table if not exists words(
  user_id bigint not null references users(id) on delete cascade, word text not null, box int not null default 0,
  due date not null, seen date not null, primary key(user_id, word));
alter table users add column if not exists sprint_best int not null default 0;
alter table users add column if not exists level text;
alter table users add column if not exists ai_report jsonb;
alter table tests add column if not exists cefr text not null default 'B1';
alter table attempts add column if not exists signals jsonb;
create table if not exists units(id text primary key, level text not null, title text not null, words jsonb not null, created_at timestamptz not null default now());
alter table units add column if not exists hidden boolean not null default false;
alter table members add column if not exists joined_at timestamptz;
alter table members alter column joined_at set default now();
alter table tests add column if not exists archived boolean not null default false;
alter table tests add column if not exists edited boolean not null default false;
alter table units add column if not exists archived boolean not null default false;
alter table units add column if not exists deleted boolean not null default false;
alter table users add column if not exists lang text not null default 'uz';
alter table users add column if not exists theme text not null default 'auto';
alter table attempts add column if not exists checked jsonb not null default '{}';
create table if not exists scores(
  week date not null, unit_id text not null, user_id bigint not null references users(id) on delete cascade,
  best int not null, plays int not null default 1, at timestamptz not null default now(), primary key(week, unit_id, user_id));
-- Dasturdagi har bir ishning eng yaxshi natijasi, foizda. Topshirilgan ishlar 3 oydan keyin o'chsa ham, o'quvchining yo'li saqlanadi.
create table if not exists progress(
  user_id bigint not null references users(id) on delete cascade, test_id text not null, best int not null,
  at timestamptz not null default now(), primary key(user_id, test_id));
alter table users add column if not exists top text;
alter table users add column if not exists week int;
-- O'qituvchi tanlagan YouTube videosi: null = tayyori, '' = videosiz
alter table tests add column if not exists video text;
-- O'qituvchi o'zgartirgan dars matni: null = tayyori (content/lessons.json)
alter table tests add column if not exists lesson jsonb;
-- Darsdagi yangi gaplarga o'qituvchi yozgan ovoz. id gapning o'zidan chiqadi (lib/lesson.ts dagi sayId).
create table if not exists voices(id text primary key, mime text not null, data bytea not null, at timestamptz not null default now());
create table if not exists lessons(
  user_id bigint not null references users(id) on delete cascade, test_id text not null,
  done boolean not null default false, at timestamptz not null default now(), primary key(user_id, test_id));
create table if not exists ai_usage(day date primary key, count int not null default 0);
`;

async function init() {
  const tests = seedTests();
  const version = createHash("sha256").update(SCHEMA + JSON.stringify(tests)).digest("hex");
  const c = await pool().connect();
  try {
    const has = await c.query("select to_regclass('meta') t");
    if (has.rows[0].t) {
      const v = await c.query("select value from meta where key='version'");
      if (v.rows[0]?.value === version) return;
    }
    await c.query("begin");
    await c.query("select pg_advisory_xact_lock(727274)");
    await c.query(SCHEMA);
    await c.query(`insert into tests(id,title,skill,level,minutes,source,status,content,sort,cefr)
      select id,title,skill,level,minutes,'seed','published',content,sort,cefr
      from jsonb_to_recordset($1::jsonb) as x(id text,title text,skill text,level text,minutes int,content jsonb,sort int,cefr text)
      on conflict(id) do update set title=excluded.title,skill=excluded.skill,level=excluded.level,minutes=excluded.minutes,content=excluded.content,sort=excluded.sort,cefr=excluded.cefr
      where not tests.edited and (tests.title,tests.skill,tests.level,tests.minutes,tests.content,tests.sort,tests.cefr)
        is distinct from (excluded.title,excluded.skill,excluded.level,excluded.minutes,excluded.content,excluded.sort,excluded.cefr)`,
      [JSON.stringify(tests.map(({ id, title, skill, level, minutes, content, cefr }, sort) => ({ id, title, skill, level, minutes, content, cefr, sort })))]);
    // Dasturdan oldingi tayyor testlar endi yo'q. Ishlatilmagani o'chadi, vazifa yoki natijasi borlari arxivda qoladi. O'qituvchi arxivdan qaytargani va tahrirlaganiga tegilmaydi.
    if ((await c.query("insert into meta values('course','1') on conflict do nothing returning key")).rowCount)
      await c.query("update tests set archived=true where source='seed' and id !~ $1", [COURSE_ID.source]);
    await c.query(`delete from tests t where source='seed' and id !~ $1 and not edited and (archived or status='deleted')
      and not exists(select 1 from attempts where test_id=t.id) and not exists(select 1 from assignments where test_id=t.id)`, [COURSE_ID.source]);
    await c.query("insert into meta values('version',$1) on conflict(key) do update set value=$1", [version]);
    await c.query("commit");
  } catch (e) { await c.query("rollback").catch(() => {}); throw e; } finally { c.release(); }
}

const ready = () => (g.vipReady ??= init().catch((e) => { g.vipReady = undefined; throw e; }));

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function q<T = any>(sql: string, args: unknown[] = []): Promise<T[]> {
  await ready();
  return (await pool().query(sql, args)).rows;
}

export async function tx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  await ready();
  const c = await pool().connect();
  try { await c.query("begin"); const r = await fn(c); await c.query("commit"); return r; }
  catch (e) { await c.query("rollback").catch(() => {}); throw e; } finally { c.release(); }
}
