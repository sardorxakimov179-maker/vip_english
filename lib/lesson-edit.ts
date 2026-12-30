/** Darsni ilovada tahrirlash: o'qituvchi to'ldiradigan maydonlar va ulardan dars yig'ish. Brauzer ham, server ham shu tekshiruvdan o'tkazadi. */
import WORDS from "../content/lessons/words.json";
import type { Vars } from "./i18n";
import { key } from "./i18n";
import { sayId, type Form, type LessonText, type Part, type Two } from "./lesson";

export type Sign = "+" | "-" | "?" | "#";
export type Role = Part[0];
export interface DraftForm { kind: Sign; tab: Two; parts: [Role, string][]; ex: string; tr: string }
export interface DraftUse extends Two { ex: string; tr: string }
export interface DraftBuild { uz: string; answer: string; other: string; extra: string }
export interface Draft {
  hook: { ask: Two; answer: string; wrong: string[]; why: Two };
  forms: DraftForm[]; uses: DraftUse[];
  slip: { wrong: string; right: string; why: Two };
  build: DraftBuild[];
  speak: Two & { sample: string };
}
/** Dars qismlari: tahrirdagi kartochkalar ham shu tartibda */
export type Block = "hook" | "forms" | "uses" | "slip" | "build" | "speak";
export const MOST = { forms: 12, parts: 8, uses: 4, build: 6, wrong: 3 };
/** Dars topilgan xato bilan saqlanmaydi: qaysi qismda va nima yetishmayotgani */
export class DraftError extends Error { constructor(public block: Block, public text: string, public vars?: Vars) { super(text); } }

const none = (): Two => ({ uz: "", en: "" });
export const emptyForm = (kind: Sign = "+"): DraftForm => ({ kind, tab: none(), parts: [["s", ""], ["v", ""]], ex: "", tr: "" });
export const emptyUse = (): DraftUse => ({ ...none(), ex: "", tr: "" });
export const emptyBuild = (): DraftBuild => ({ uz: "", answer: "", other: "", extra: "" });

/* ---------- misoldagi ranglar ---------- */

/** Misol harflari va har birining rangi: h yordamchi so'z, v fe'l */
export interface Marked { text: string; roles: ("" | "h" | "v")[] }
export function unmark(ex: string): Marked {
  let text = "", on: "" | "h" | "v" = ""; const roles: Marked["roles"] = [];
  for (const c of ex) { if (c === "*") on = on ? "" : "h"; else if (c === "_") on = on ? "" : "v"; else { text += c; for (let i = 0; i < c.length; i++) roles.push(on); } }
  return { text, roles };
}
/** Bitta rangdagi yonma-yon so'zlar bitta belgi ichiga olinadi, bo'sh joy chetda qolmaydi */
export function mark({ text, roles }: Marked) {
  const r = [...roles];
  for (const m of text.matchAll(/\s+/g)) { const a = r[m.index - 1], b = r[m.index + m[0].length]; r.fill(a && a === b ? a : "", m.index, m.index + m[0].length); }
  let out = "", on = "";
  for (let i = 0; i <= text.length; i++) { const x = r[i] ?? ""; if (x !== on) { out += on === "h" ? "*" : on === "v" ? "_" : ""; out += x === "h" ? "*" : x === "v" ? "_" : ""; on = x; } out += text[i] ?? ""; }
  return out;
}
/** Gap tahrirlanganda o'zgarmagan so'zlarning rangi joyida qoladi */
export function retype(old: Marked, input: string): Marked {
  const text = input.replace(/[*_]/g, ""), most = Math.min(old.text.length, text.length);
  let a = 0, b = 0;
  while (a < most && old.text[a] === text[a]) a++;
  while (b < most - a && old.text[old.text.length - 1 - b] === text[text.length - 1 - b]) b++;
  const added = text.length - a - b, left = old.roles[a - 1] ?? "", right = old.roles[old.roles.length - b] ?? "";
  // So'z ichiga yoki yoniga yozilgan harf o'sha so'zning rangini oladi, yangi so'z rangsiz bo'ladi
  const mid = text.slice(a, a + added), role = !mid || /\s/.test(mid) ? (left && left === right ? left : "") : left && !/\s/.test(text[a - 1] ?? " ") ? left : right && !/\s/.test(text[a + added] ?? " ") ? right : "";
  return { text, roles: [...old.roles.slice(0, a), ...Array<"" | "h" | "v">(added).fill(role), ...old.roles.slice(old.roles.length - b)] };
}
/** Rang beriladigan bo'laklar: so'zlar, I'll kabi qisqartmaning dumi alohida */
export function chunks(text: string) {
  return [...text.matchAll(/\S+/g)].flatMap((m) => {
    const t = /^(.+?)(['’](?:ll|re|ve|s|m|d))([.,!?]*)$/i.exec(m[0]);
    return t ? [{ at: m.index, end: m.index + t[1].length }, { at: m.index + t[1].length, end: m.index + m[0].length }] : [{ at: m.index, end: m.index + m[0].length }];
  }).filter((x) => /[\p{L}\d]/u.test(text.slice(x.at, x.end)));
}

/* ---------- darsdan maydonlarga ---------- */

const words = (s: string) => s.replace(/[.!?…]+$/, "").split(" ").filter(Boolean);
/** Inglizchasi alohida yozilmagan bo'lsa, maydon bo'sh turadi */
const open = (t?: Two): Two => ({ uz: t?.uz ?? "", en: t && t.en !== t.uz ? t.en : "" });
export function toDraft(l: LessonText | null): Draft {
  return {
    hook: { ask: open(l?.hook?.ask), answer: l?.hook?.answer ?? "", wrong: l?.hook ? l.hook.options.filter((o) => o !== l.hook!.answer) : ["", ""], why: open(l?.hook?.why) },
    forms: (l?.forms ?? []).map((f) => ({ kind: f.tab ? "#" : f.sign!, tab: open(f.tab), parts: f.parts.map(([r, t]) => [r, t]), ex: f.ex, tr: f.tr })),
    uses: (l?.uses ?? []).map((u) => ({ ...open(u), ex: u.ex, tr: u.tr })),
    slip: { wrong: l?.slip?.wrong ?? "", right: l?.slip?.right ?? "", why: open(l?.slip?.why) },
    build: (l?.build ?? []).map((b) => {
      const rest = [...b.words]; for (const w of words(b.answers[0])) { const i = rest.indexOf(w); if (i >= 0) rest.splice(i, 1); }
      return { uz: b.uz, answer: b.answers[0], other: b.answers.slice(1).join("\n"), extra: rest.join(", ") };
    }),
    speak: { ...open(l?.speak), sample: l?.speak?.sample ?? "" },
  };
}

/* ---------- maydonlardan darsga ---------- */

const line = (x: unknown, max = 200) => String(x ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const both = (t: Partial<Two> | undefined, max?: number): Two => { const uz = line(t?.uz, max), en = line(t?.en, max); return { uz: uz || en, en: en || uz }; };
const list = <T,>(x: T[] | undefined, most: number) => (Array.isArray(x) ? x.slice(0, most) : []);
const upper = (s: string) => s.replace(/^(["'“‘(]*)(\p{Ll})/u, (_, a: string, b: string) => a + b.toUpperCase());
/** Gap oxirida tinish belgisi bo'lmasa, nuqta qo'yiladi */
const sentence = (s: string) => { const x = upper(s); return !x || /[.!?…]["'”’)]*$/.test(x) ? x : `${x}.`; };
/** Tuziladigan gap: oxirida aniq bitta tinish belgisi turadi, ekran uni so'zlardan ajratib oladi */
const built = (s: string) => { const m = /^(.*?)[\s.!?…]*?([.!?])?…*$/.exec(s)!; return m[1] ? `${upper(m[1])}${m[2] ?? "."}` : ""; };
/** Har safar bir xil chiqadigan aralashtirish */
const mix = (x: string[], seed: string) => x.map((v, i) => [sayId(`${v}|${i}|${seed}`), v]).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map((v) => v[1]);
/** Formuladagi o'zbekcha so'zning inglizchasi: ega → subject (scripts/build-lessons.mjs ham shunday qiladi) */
const english = (s: string) => { const x = s.replace(/[A-Za-z'‘’-]+(?: [a-z'‘’-]+)*/g, (m) => (WORDS as Record<string, string>)[m] ?? m); return x === s ? undefined : x; };
const ROLES = ["s", "h", "v", "o"];

/** Maydonlardan dars yig'adi. Butunlay bo'sh qism tashlab ketiladi, chala to'ldirilgani xato bo'ladi. */
export function fromDraft(d: Draft): LessonText {
  const stop = (block: Block, text: string, vars?: Vars): never => { throw new DraftError(block, text, vars); };
  const l: LessonText = { forms: [], uses: [], build: [] };

  const ask = both(d?.hook?.ask, 240), answer = line(d?.hook?.answer), why = both(d?.hook?.why, 240);
  const wrong = [...new Set(list(d?.hook?.wrong, MOST.wrong).map((x) => line(x)).filter(Boolean))].filter((x) => x !== answer);
  if (ask.uz || answer || wrong.length) {
    if (!ask.uz) stop("hook", key("Savolni yozing."));
    if (!answer) stop("hook", key("To'g'ri javobni yozing."));
    if (!wrong.length) stop("hook", key("Kamida bitta noto'g'ri variant yozing. U to'g'ri javobdan farq qilsin."));
    l.hook = { ask, options: mix([answer, ...wrong], ask.uz), answer, why };
  }
  list(d?.forms, MOST.forms).forEach((f, i) => {
    const parts = list(f?.parts, MOST.parts).map(([r, t]): Part => { const s = line(t, 60), e = english(s), role = ROLES.includes(r) ? r : "o"; return e ? [role, s, e] : [role, s]; }).filter((p) => p[1]);
    const m = unmark(line(f?.ex)), tr = line(f?.tr), n = i + 1; m.text = m.text.trimEnd();
    if (!parts.length && !m.text && !tr) return;
    if (!parts.length) stop("forms", key("{n}-formula: bo'laklarini yozing."), { n });
    if (!m.text) stop("forms", key("{n}-formula: misol gap yozing."), { n });
    if (!tr) stop("forms", key("{n}-formula: misolning tarjimasini yozing."), { n });
    const tab = both(f.tab, 40), base: Omit<Form, "sign" | "tab"> = { parts, ex: ended(m), tr };
    if (f.kind === "#" && !tab.uz) stop("forms", key("{n}-formula: nomini yozing."), { n });
    l.forms.push(f.kind === "#" ? { tab, ...base } : { sign: f.kind === "-" || f.kind === "?" ? f.kind : "+", ...base });
  });
  list(d?.uses, MOST.uses).forEach((u, i) => {
    const t = both(u, 120), m = unmark(line(u?.ex)), tr = line(u?.tr), n = i + 1; m.text = m.text.trimEnd();
    if (!t.uz && !m.text && !tr) return;
    if (!t.uz) stop("uses", key("{n}-holat: qachon ishlatilishini yozing."), { n });
    if (!m.text) stop("uses", key("{n}-holat: misol gap yozing."), { n });
    if (!tr) stop("uses", key("{n}-holat: misolning tarjimasini yozing."), { n });
    l.uses.push({ ...t, ex: ended(m), tr });
  });
  const bad = sentence(line(d?.slip?.wrong)), right = sentence(line(d?.slip?.right));
  if (bad || right) {
    if (!bad || !right) stop("slip", key("Xato gapni ham, to'g'risini ham yozing."));
    if (bad === right) stop("slip", key("Xato gap bilan to'g'ri gap bir xil."));
    l.slip = { wrong: bad, right, why: both(d.slip.why, 240) };
  }
  list(d?.build, MOST.build).forEach((b, i) => {
    const uz = line(b?.uz), first = built(line(b?.answer)), n = i + 1, w = words(first);
    if (!uz && !first) return;
    if (!uz) stop("build", key("{n}-gap: o'zbekchasini yozing."), { n });
    if (w.length < 2) stop("build", key("{n}-gap: inglizchasida kamida ikkita so'z bo'lsin."), { n });
    const others = String(b.other ?? "").split("\n").map((x) => built(line(x))).filter((x) => x && x !== first).slice(0, 3);
    for (const o of others) if (words(o).sort().join(" ") !== [...w].sort().join(" ")) stop("build", key("{n}-gap: boshqa to'g'ri tartibda ham aynan shu so'zlar bo'lsin. Bosh harf va vergul ham bir xil yozilsin."), { n });
    const has = new Set(w.map((x) => x.toLowerCase().replace(/[,;:]$/, "")));
    const extra = [...new Set(String(b.extra ?? "").split(/[,\n]/).map((x) => line(x, 40)).filter((x) => x && !has.has(x.toLowerCase())))].slice(0, 4);
    let bank = mix([...w, ...extra], uz); if (bank.slice(0, w.length).join(" ") === w.join(" ")) bank = [...bank].reverse();
    l.build.push({ uz, answers: [first, ...others], words: bank });
  });
  const speak = both(d?.speak, 240), sample = sentence(line(d?.speak?.sample, 400));
  if (speak.uz || sample) {
    if (!speak.uz) stop("speak", key("Gapirish uchun savol yozing."));
    if (!sample) stop("speak", key("Namuna javob yozing."));
    l.speak = { ...speak, sample };
  }
  if (!l.hook && !l.forms.length && !l.uses.length && !l.slip && !l.build.length && !l.speak) stop("forms", key("Dars bo'sh. Kamida bitta qismini to'ldiring."));
  return l;
}
/** Misol bosh harf bilan boshlanadi va tinish belgisi bilan tugaydi, ranglari joyida qoladi */
function ended(m: Marked) {
  const text = sentence(m.text);
  return mark({ text, roles: Array.from({ length: text.length }, (_, i) => m.roles[i] ?? "") });
}
