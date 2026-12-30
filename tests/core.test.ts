import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { existsSync, readdirSync } from "node:fs";
import { test } from "node:test";
import { estimateBand, gradeAnswers, normalize, wordCount } from "../lib/grade";
import { shortName } from "../lib/rating";
import { seedTests } from "../lib/seeds";
import { addSignals, assess } from "../lib/integrity";
import { LEVELS } from "../lib/levels";
import { parseWords } from "../lib/words";
import units from "../content/words.json";
import { secretMatches, verifyInitData, webhookSecret } from "../lib/telegram";
import { SKILLS, cleanContent, hideAnswers } from "../lib/validate";
import course from "../content/course.json";
import { courseId, isFinal } from "../lib/course-id";
import { examOf, nextLevel } from "../lib/course";
import { isAuto } from "../lib/types";
import { isLesson, plain, sayId, spoken, youtubeId } from "../lib/lesson";
import { DraftError, chunks, fromDraft, mark, retype, toDraft, unmark, type Draft } from "../lib/lesson-edit";
import { LESSONS } from "../lib/lessons";

const TOKEN = "123:test";
function sign(fields: Record<string, string>, token = TOKEN) {
  const check = Object.entries(fields).map(([k, v]) => `${k}=${v}`).sort().join("\n");
  const secret = createHmac("sha256", "WebAppData").update(token).digest();
  return new URLSearchParams({ ...fields, hash: createHmac("sha256", secret).update(check).digest("hex") }).toString();
}
const now = () => String(Math.floor(Date.now() / 1000));
const user = JSON.stringify({ id: 77, first_name: "Ali" });

test("Telegram imzosi: to'g'risi o'tadi, soxta va eskisi o'tmaydi", () => {
  const good = sign({ user, auth_date: now() });
  assert.equal(verifyInitData(good, TOKEN)?.id, 77);
  assert.equal(verifyInitData(good.replace("77", "78"), TOKEN), null);
  assert.equal(verifyInitData(sign({ user, auth_date: now() }, "boshqa"), TOKEN), null);
  assert.equal(verifyInitData(sign({ user, auth_date: "1000" }), TOKEN), null);
  assert.equal(verifyInitData(sign({ user }), TOKEN), null);
  assert.equal(verifyInitData(sign({ user, auth_date: now() }, ""), ""), null);
  assert.equal(secretMatches(webhookSecret(TOKEN), TOKEN), true);
  assert.equal(secretMatches("x", TOKEN), false);
  assert.equal(secretMatches(webhookSecret(""), ""), false);
});

test("javoblar: harf, tinish belgi va artikl farq qilmaydi", () => {
  const qs = [{ prompt: "", answer: ["35", "thirty-five"] }, { prompt: "", answer: ["library"] }, { prompt: "", options: ["True", "False"], answer: ["True"] }, { prompt: "", answer: ["x"] }];
  const r = gradeAnswers(qs, { 0: "£35", 1: " The LIBRARY. ", 2: "False" });
  assert.deepEqual(r.marks.map((m) => m.ok), [true, true, false, false]);
  assert.equal(r.correct, 2);
  assert.equal(estimateBand(40, 40, "C2"), 9);
  assert.equal(estimateBand(0, 10, "B1"), 2);
  assert.equal(estimateBand(10, 10, "B1"), 5);
  assert.equal(estimateBand(10, 10, "A1"), null);
  assert.equal(wordCount("Hello,  world - it's me"), 4);
});

test("javoblar: bir xil ma'nodagi yozilishlar teng, boshqa javoblar teng emas", () => {
  for (const [a, b] of [["1,500", "1500"], ["1 500", "1500"], ["part-time", "part time"], ["7pm", "7 pm"], ["£3.50", "3.50"], ["it’s", "it's"], ["The  Park.", "park"]]) assert.equal(normalize(a), normalize(b), `${a} va ${b}`);
  for (const [a, b] of [["15", "50"], ["1,50", "150"], ["cat", "cats"], ["there", "here"], ["a", ""]]) assert.notEqual(normalize(a), normalize(b), `${a} va ${b}`);
});

test("reytingda familiya qisqaradi", () => {
  assert.equal(shortName("Aziza Karimova"), "Aziza K.");
  assert.equal(shortName("  Ali "), "Ali");
  assert.equal(shortName("Ali Valiyev Salimovich"), "Ali V.");
});

test("tayyor testlar to'liq va o'z javobi bilan to'g'ri baholanadi", () => {
  const tests = seedTests();
  assert.equal(new Set(tests.map((t) => t.id)).size, tests.length);
  for (const t of tests) {
    const clean = cleanContent(t.skill, t.content, true);
    // O'qituvchi tayyor testni o'zgartirmay saqlasa ham, hech narsa yo'qolmaydi. Imtihon tahrirlanmaydi.
    if (!t.content.pick) for (const [k, v] of Object.entries(t.content)) assert.deepEqual((clean as Record<string, unknown>)[k], k === "questions" ? clean.questions : v, `${t.id}: ${k}`);
    if (t.content.audio) assert.ok(existsSync(`public${t.content.audio}`), t.id);
    if (isAuto(t.skill)) {
      const qs = t.content.questions!;
      const g = gradeAnswers(qs, Object.fromEntries(qs.map((q, i) => [i, q.answer![0]])));
      assert.equal(g.correct, g.total, t.id);
      const source = (t.content.passage ?? t.content.transcript ?? "").toLowerCase();
      if (t.skill === "reading" || t.skill === "listening") for (const q of qs) if (!q.options) assert.ok(q.answer!.some((a) => source.includes(a.toLowerCase())), `${t.id}: ${q.prompt}`);
    }
    const hidden = JSON.stringify(hideAnswers(t.content));
    assert.ok(!/"(answer|explain|transcript|model)":/.test(hidden), t.id);
  }
});

test("Reading va Listening: savollar matndagi tartibda, to'g'ri javob uzunligidan bilinmaydi", () => {
  const squash = (s: string) => s.toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, " ");
  for (const l of LEVELS) for (const skill of ["reading", "listening"]) {
    let long = 0, short = 0, all = 0, yes = 0, no = 0;
    for (const t of seedTests().filter((x) => x.cefr === l && x.skill === skill)) {
      const text = squash(t.content.passage ?? t.content.transcript ?? "");
      let kind = "", at = 0;
      for (const { prompt, options, answer, explain } of t.content.questions!) {
        const flag = options?.[0] === "True", now = !options ? "=" : flag ? "T" : prompt.startsWith("Which paragraph") ? "P" : "?";
        if (now !== kind) { kind = now; at = 0; }
        if (explain) { const p = text.indexOf(squash(explain.slice(1, -1))); assert.ok(p >= at, `${t.id}: ${prompt}`); at = p; }
        if (flag) { yes += +(answer![0] === "True"); no += +(answer![0] === "False"); }
        else if (options) { const a = answer![0].length, rest = options.filter((o) => o !== answer![0]).map((o) => o.length); all++; long += +(a > Math.max(...rest)); short += +(a < Math.min(...rest)); }
      }
    }
    // Uch variantda tasodifiy ulush 33%
    assert.ok(long / all < 0.45 && short / all < 0.45, `${l} ${skill}: eng uzuni ${long}, eng qisqasi ${short}, jami ${all}`);
    assert.ok(Math.abs(yes - no) <= 6, `${l} ${skill}: True ${yes}, False ${no}`);
  }
});

test("to'liq bo'lmagan testni tasdiqlab bo'lmaydi", () => {
  assert.throws(() => cleanContent("reading", { passage: "x", questions: [{ prompt: "a", options: ["A", "B"], answer: ["C"] }] }, true));
  assert.throws(() => cleanContent("listening", { questions: [{ prompt: "a", answer: ["b"] }] }, true));
  assert.throws(() => cleanContent("reading", { passage: "x", questions: [] }, true));
  assert.equal(cleanContent("listening", { audio: "https://yomon.uz/x.mp3", questions: [] }, false).audio, undefined);
});

test("har darajada barcha skill va so'zlar bor", () => {
  const tests = seedTests();
  for (const l of LEVELS) {
    for (const s of SKILLS) assert.ok(tests.filter((t) => t.cefr === l && t.skill === s).length >= 12, `${l} ${s}`);
    const own = units.filter((u) => u.level === l);
    assert.ok(own.length >= 2, l);
    const uz = own.flatMap((u) => u.words.map((w) => w.uz));
    assert.equal(new Set(uz).size, uz.length, `${l}: bir xil tarjima`);
  }
  // Avval dastur unitlari 1 dan 24 gacha, keyin qo'shimchalari
  for (const l of LEVELS) assert.deepEqual(units.filter((u) => u.level === l).map((u) => u.n ?? 0), [...Array.from({ length: 24 }, (_, i) => i + 1), ...units.filter((u) => u.level === l && !u.n).map(() => 0)]);
  const all = units.flatMap((u) => u.words);
  assert.equal(new Set(all.map((w) => w.word)).size, all.length);
  for (const w of all) assert.ok(w.example.toLowerCase().includes(w.word.toLowerCase()), w.word);
});

test("dastur: har darajada 12 hafta, har haftada yetti test va ikkita unit", () => {
  const ids = new Set(units.map((u) => u.id)), tests = seedTests().filter((t) => courseId(t.id));
  assert.equal(tests.length, 6 * (12 * 7 + 1));
  for (const l of LEVELS) {
    const weeks = course.weeks.filter((w) => w.level === l);
    assert.deepEqual(weeks.map((w) => w.n), Array.from({ length: 12 }, (_, i) => i + 1));
    for (const w of weeks) {
      const kinds = tests.filter((t) => { const c = courseId(t.id)!; return c.level === l && c.week === w.n; }).map((t) => t.skill);
      assert.deepEqual([...kinds].sort(), [...SKILLS, "grammar"].sort(), `${l} ${w.n}`); // grammatika ikki marta: mavzu va haftalik test
      assert.ok(w.units.length === 2 && w.units.every((u) => ids.has(u)), `${l} ${w.n}`);
    }
  }
  assert.equal(courseId("t-a1-01-g"), null);
  assert.equal(courseId("l-a1-new-friend"), null);
  assert.deepEqual([isFinal("b1-04-q"), isFinal("b1-exam"), isFinal("b1-04-g")], [true, true, false]);
  assert.deepEqual([nextLevel("A1"), nextLevel("C2")], ["A2", null]);
});

test("imtihon: har safar 40 ta turli savol, bo'limlari to'g'ri raqamlangan", () => {
  for (const l of LEVELS) {
    const t = seedTests().find((x) => x.id === `${l.toLowerCase()}-exam`)!, a = examOf(t.content), b = examOf(t.content);
    assert.equal(a.questions!.length, 40);
    assert.equal(new Set(a.questions!.map((q) => `${q.prompt}|${q.options}`)).size, 40, l);
    assert.notDeepEqual(a.questions!.map((q) => q.prompt), b.questions!.map((q) => q.prompt));
    assert.equal(a.pick, undefined);
    assert.deepEqual(a.questions!.flatMap((q, i) => (q.section ? [[i, q.section]] : [])), [[0, "1–24-savollar. To'g'ri javobni tanlang."], [24, "25–40-savollar. Gapga mos so'zni tanlang."]]);
  }
  const plain = { questions: [{ prompt: "a", answer: ["b"] }] };
  assert.deepEqual(examOf(plain), plain);
});

test("so'zlar ro'yxati turli ko'rinishda o'qiladi", () => {
  assert.deepEqual(parseWords("1. apple - olma - I eat an apple.\nwell-known – mashhur\ncar | mashina\ndog\tit\n\n"), [
    { word: "apple", uz: "olma", example: "I eat an apple." }, { word: "well-known", uz: "mashhur", example: "" },
    { word: "car", uz: "mashina", example: "" }, { word: "dog", uz: "it", example: "" }]);
  assert.throws(() => parseWords("apple"), /1-qatorda tarjima yo'q/);
  assert.throws(() => parseWords(""));
});

test("mustaqillik belgilari", () => {
  const essay = Array(120).fill("word").join(" ");
  const own = addSignals(null, { typed: essay.length });
  assert.equal(assess({ skill: "writing", seconds: 600, signals: own, essay })?.level, "ok");
  assert.equal(assess({ skill: "writing", seconds: 60, signals: own, essay })?.level, "risk");
  assert.equal(assess({ skill: "writing", seconds: 600, signals: addSignals(null, {}), essay })?.level, "risk");
  assert.equal(assess({ skill: "writing", seconds: 600, signals: addSignals(own, { pastes: 1 }), essay })?.level, "check");
  assert.equal(assess({ skill: "reading", seconds: 300, correct: 9, total: 10, signals: addSignals(null, { away: 1, awaySec: 20 }) })?.level, "ok");
  assert.equal(assess({ skill: "reading", seconds: 300, signals: null }), null);
  assert.deepEqual(addSignals(own, { away: -5, pastes: "x", awaySec: Infinity }), own);
});

test("darslar: har grammatika mavzusida bor, topshiriqlari yechiladi, ovozlari joyida", () => {
  const ids = seedTests().map((t) => t.id).filter(isLesson);
  assert.equal(ids.length, 72);
  assert.deepEqual(Object.keys(LESSONS).sort(), [...ids].sort());
  const files = new Map<string, string>();
  for (const [id, l] of Object.entries(LESSONS)) {
    assert.ok(l.forms.length && l.forms.every((f) => f.parts.length && (f.sign || f.tab)), id);
    assert.ok(l.uses.length >= 2 && l.hook && l.hook.options.includes(l.hook.answer) && l.speak && l.slip && l.slip.right !== l.slip.wrong, id);
    for (const b of l.build) for (const a of b.answers) {
      const left = [...b.words];
      for (const w of a.slice(0, -1).split(" ")) { const i = left.indexOf(w); assert.ok(i >= 0, `${id}: ${a} (${w})`); left.splice(i, 1); }
      assert.ok(left.length <= 2, `${id}: ${a}`);
    }
    for (const s of spoken(l)) {
      const file = sayId(s);
      assert.ok((files.get(file) ?? s) === s, `ovoz nomi takrorlandi: ${s}`); files.set(file, s);
      assert.ok(existsSync(`public/audio/say/${file}.mp3`), `ovozi yo'q: ${id} ${s}`);
    }
    if (l.video) assert.ok(youtubeId(l.video.id) === l.video.id && l.video.title && l.video.by, id);
  }
  assert.deepEqual(readdirSync("public/audio/say").filter((f) => !files.has(f.replace(".mp3", ""))), [], "ortiqcha ovoz fayllari");
  assert.equal(sayId("I _work_ every day."), sayId(plain("I _work_ every day.")));
});

test("YouTube havolasi: hamma ko'rinishi taniladi, boshqa sayt o'tmaydi", () => {
  for (const u of ["https://youtu.be/dQw4w9WgXcQ?si=x", "https://www.youtube.com/watch?app=desktop&v=dQw4w9WgXcQ&t=5s", "m.youtube.com/watch?v=dQw4w9WgXcQ", " https://youtube.com/shorts/dQw4w9WgXcQ ", "https://www.youtube.com/embed/dQw4w9WgXcQ"]) assert.equal(youtubeId(u), "dQw4w9WgXcQ", u);
  for (const u of ["", "salom", "https://vimeo.com/1", "https://youtube.com.x.uz/watch?v=dQw4w9WgXcQ", "javascript:alert(1)", "https://youtu.be/dQw4w9WgXcQQQ", "https://www.youtube.com/@BBC"]) assert.equal(youtubeId(u), null, u);
});

test("dars tahriri: tayyor darslar maydonlarga o'tib, o'zgarmay qaytadi", () => {
  for (const [id, l] of Object.entries(LESSONS)) {
    const back = fromDraft(toDraft(l)), sort = (x: string[]) => [...x].sort();
    assert.deepEqual(back.forms, l.forms, id); assert.deepEqual(back.uses, l.uses, id); assert.deepEqual(back.slip, l.slip, id); assert.deepEqual(back.speak, l.speak, id);
    assert.deepEqual({ ...back.hook, options: sort(back.hook!.options) }, { ...l.hook, options: sort(l.hook!.options) }, id);
    assert.deepEqual(back.build.map((b) => ({ ...b, words: sort(b.words) })), l.build.map((b) => ({ ...b, words: sort(b.words) })), id);
    assert.deepEqual(new Set(spoken(back)), new Set(spoken(l)), id);
  }
});

test("dars tahriri: bo'sh qism tashlanadi, chalasi aytiladi, gap tartibga solinadi", () => {
  const empty = toDraft(null), base = (p: Partial<Draft>): Draft => ({ ...empty, ...p });
  const fails = (p: Partial<Draft>, block: string, vars?: object) => assert.throws(() => fromDraft(base(p)), (e) => e instanceof DraftError && e.block === block && (!vars || JSON.stringify(e.vars) === JSON.stringify(vars)));
  fails({}, "forms"); assert.throws(() => fromDraft({} as Draft), DraftError); assert.throws(() => fromDraft(null as unknown as Draft), DraftError);
  const b = (uz: string, answer: string, extra = "", other = "") => ({ uz, answer, extra, other });
  const l = fromDraft(base({ build: [b("Men uydaman", " i  am at home ", "is, AM, , is, was"), b("", "")] }));
  assert.equal(l.build.length, 1); assert.deepEqual(l.build[0].answers, ["I am at home."]); assert.deepEqual([...l.build[0].words].sort(), ["I", "am", "at", "home", "is", "was"]);
  assert.ok(!l.hook && !l.slip && !l.speak && !l.forms.length);
  // Ekran oxirgi bitta belgini olib tashlab so'zlarga ajratadi: shunda ham yechilsin
  for (const s of ["Wow, it works!!", "Really?!", "He said \"go now.\"", "Wait a minute…", "it's 5 p.m.", "Are you ok ?"]) {
    let x; try { x = fromDraft(base({ build: [b("a", s, "zzz")] })).build[0]; } catch { continue; }
    const left = [...x.words]; for (const w of x.answers[0].slice(0, -1).split(" ")) { const i = left.indexOf(w); assert.ok(i >= 0, `${s}: ${x.answers[0]} (${w}) ${x.words}`); left.splice(i, 1); }
    assert.deepEqual(left, ["zzz"], s); assert.match(x.answers[0], /[^.!?\s][.!?]$/, s);
  }
  fails({ build: [b("a", "one two"), b("b", "one")] }, "build", { n: 2 }); fails({ build: [b("a", "I often go", "", "Often I go there")] }, "build", { n: 1 });
  fails({ hook: { ...empty.hook, ask: { uz: "Nima?", en: "" }, answer: "a", wrong: ["a", " "] } }, "hook"); fails({ slip: { ...empty.slip, right: "Ok." } }, "slip"); fails({ speak: { uz: "x", en: "", sample: "" } }, "speak");
  const f = { kind: "+" as const, tab: { uz: "", en: "" }, parts: [["s", "ega"], ["zz", "x"], ["v", " "]] as never, ex: "she *is* _going home", tr: "U uyga ketyapti" };
  const [g] = fromDraft(base({ forms: [f] })).forms; assert.deepEqual(g, { sign: "+", parts: [["s", "ega", "subject"], ["o", "x"]], ex: "She *is* _going home_.", tr: "U uyga ketyapti" });
  fails({ forms: [f, { ...f, kind: "#" }] }, "forms", { n: 2 }); assert.equal(fromDraft(base({ hook: { ask: { uz: "Savol", en: "" }, answer: "a", wrong: ["b"], why: { uz: "", en: "" } } })).hook!.ask.en, "Savol");
});

test("dars tahriri: gap yozilganda so'zlar rangi joyida qoladi", () => {
  const type = (ex: string, to: string) => mark(retype(unmark(ex), to));
  assert.equal(type("I *didn't* _see_ him.", "I *didn't* _see_ her."), "I *didn't* _see_ her."); assert.equal(type("She _works_ here.", "She _works_ in a bank here."), "She _works_ in a bank here.");
  assert.equal(type("She _work_ here.", "She works here."), "She _works_ here."); assert.equal(type("She _works_.", ""), ""); assert.equal(type("", "Hi *there*_"), "Hi there");
  assert.equal(type("I *have never* _eaten_ sushi.", "I have really never eaten sushi."), "I *have really never* _eaten_ sushi."); assert.equal(type("*Did* you _eat_?", "*Did* you both _eat_?"), "*Did* you both _eat_?");
  for (const l of Object.values(LESSONS)) for (const x of [...l.forms, ...l.uses]) assert.equal(mark(unmark(x.ex)), x.ex);
  assert.deepEqual(chunks("I'll go, isn't it?").map((c) => "I'll go, isn't it?".slice(c.at, c.end)), ["I", "'ll", "go,", "isn't", "it?"]);
});
