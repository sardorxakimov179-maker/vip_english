import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { estimateBand, gradeAnswers, normalize, wordCount } from "../lib/grade";
import { shortName } from "../lib/rating";
import { seedTests } from "../lib/seeds";
import { addSignals, assess } from "../lib/integrity";
import { LEVELS } from "../lib/levels";
import { parseWords } from "../lib/words";
import units from "../content/words.json";
import { secretMatches, verifyInitData, webhookSecret } from "../lib/telegram";
import { cleanContent, hideAnswers } from "../lib/validate";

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
    cleanContent(t.skill, t.content, true);
    if (t.content.audio) assert.ok(existsSync(`public${t.content.audio}`), t.id);
    if (t.skill === "reading" || t.skill === "listening") {
      const qs = t.content.questions!;
      const g = gradeAnswers(qs, Object.fromEntries(qs.map((q, i) => [i, q.answer![0]])));
      assert.equal(g.correct, g.total, t.id);
      const source = (t.content.passage ?? t.content.transcript)!.toLowerCase();
      for (const q of qs) if (!q.options) assert.ok(q.answer!.some((a) => source.includes(a.toLowerCase())), `${t.id}: ${q.prompt}`);
    }
    const hidden = JSON.stringify(hideAnswers(t.content));
    assert.ok(!hidden.includes('"answer"') && !hidden.includes('"explain"') && !hidden.includes('"transcript"'));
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
    for (const s of ["listening", "reading", "writing", "speaking"]) assert.ok(tests.filter((t) => t.cefr === l && t.skill === s).length >= 2, `${l} ${s}`);
    const own = units.filter((u) => u.level === l);
    assert.ok(own.length >= 2, l);
    const uz = own.flatMap((u) => u.words.map((w) => w.uz));
    assert.equal(new Set(uz).size, uz.length, `${l}: bir xil tarjima`);
  }
  const all = units.flatMap((u) => u.words);
  assert.equal(new Set(all.map((w) => w.word)).size, all.length);
  for (const w of all) assert.ok(w.example.toLowerCase().includes(w.word.toLowerCase()), w.word);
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
