import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";
import en from "../content/en.json";
import units from "../content/words.json";
import courseNames from "../content/names.json";
import { EN as TEXTS } from "../lib/en";
import { EN, say } from "../lib/i18n";
import { inEnglish, section } from "../lib/content-en";
import { seedTests } from "../lib/seeds";
import type { Mark } from "../lib/types";

// Kodda tarjima qilinadigan matnlar shu chaqiruvlar ichida turadi
const CALLS = /^(tr|say|key|html|need|flag|AppError|useMemo)$/;
const files = ["components", "lib", "app"].flatMap((d) => (readdirSync(d, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f)).map((f) => `${d}/${f}`)).filter((f) => f !== "lib/en.ts");

function keysOf(file: string) {
  const out = new Set<string>(), src = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  // Birinchi matnli argument: "…" yoki shart ? "…" : "…"
  const texts = (n: ts.Expression): string[] => ts.isStringLiteral(n) ? [n.text] : ts.isConditionalExpression(n) ? [...texts(n.whenTrue), ...texts(n.whenFalse)] : ts.isParenthesizedExpression(n) ? texts(n.expression)
    : ts.isBinaryExpression(n) ? texts(n.right) : [];
  const walk = (n: ts.Node) => {
    if ((ts.isCallExpression(n) || ts.isNewExpression(n)) && CALLS.test(n.expression.getText())) for (const a of n.arguments ?? []) for (const t of texts(a)) if (/[a-z]{2}/i.test(t) && !/^(uz|en|id)$/.test(t)) out.add(t);
    ts.forEachChild(n, walk);
  };
  walk(src);
  return out;
}
export const keys = new Set(files.flatMap((f) => [...keysOf(f)]));
// Bazadan keladigan, lekin ekranda tarjima qilinadigan nomlar: tayyor unitlar va test turlari
const names = new Set([...units.map((u) => u.title), ...seedTests().map((t) => t.level).filter((l) => l && !/^(Part|Task|IELTS)/.test(l))]);
const slots = (s: string) => [...new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort().join();

test("har bir matnning inglizchasi bor va qiymatlari mos", () => {
  const all = [...keys, ...names], missing = all.filter((k) => !Object.hasOwn(EN, k));
  assert.deepEqual(missing, []);
  for (const k of all) for (const form of EN[k].split("|")) assert.ok([slots(k), slots(k).split(",").filter((x) => x !== "n").join()].includes(slots(form)), `${k} => ${form}`);
});

test("lug'atda ishlatilmaydigan matn yo'q", () => assert.deepEqual(Object.keys(TEXTS).filter((k) => !keys.has(k) && !names.has(k)), []));

test("dasturdagi hafta va unit nomlari ekran matnlari bilan aralashib ketmagan", () => {
  for (const [uz, en] of Object.entries(courseNames.en)) if (Object.hasOwn(TEXTS, uz)) assert.equal(TEXTS[uz], en, uz);
});

test("inglizcha matnda o'zbekcha so'z qolmagan", () => {
  const uz = /\b(va|bilan|uchun|qiling|bosing|emas|yo'q|bo'lsa|topildi|darajasi|savol|vazifa)\b|o'z\b/i;
  assert.deepEqual([...Object.values(EN), ...Object.values(en)].filter((v) => uz.test(v)), []);
});

test("say: til, qiymat va ko'plik", () => {
  assert.equal(say("uz", "{n} daqiqa", { n: 5 }), "5 daqiqa");
  assert.equal(say("en", "{n} daqiqa", { n: 5 }), "5 minutes");
  assert.equal(say("en", "{n} daqiqa", { n: 1 }), "1 minute");
  assert.equal(say("en", "O'qituvchi yozgan nom"), "O'qituvchi yozgan nom");
  assert.equal(say("uz", "{n} daqiqa", { n: "$&" }), "$& daqiqa");
});

test("tayyor testlardagi ko'rsatma, maslahat va izohlar inglizcha chiqadi", () => {
  assert.equal(section("1–3-savollar. To'g'ri javobni tanlang."), "Questions 1–3. Choose the correct answer.");
  assert.equal(section("4-savol. Bitta so'z yozing."), "Question 4. Write one word.");
  // Qo'shtirnoq ichidagi iqtibos, "o'clock" va "Leo's" hisobga olinmaydi
  const uz = /[og]'(?!s\b|clock)[a-z]|\b(va|uchun|bilan|emas|yozing|tanlang|deydi|savollar)\b/i;
  for (const t of seedTests()) {
    const marks: Mark[] = (t.content.questions ?? []).map((q) => ({ given: "", ok: false, answer: "", explain: q.explain ?? "" })), e = inEnglish({ content: t.content, marks });
    const shown = [...(e.content.tips ?? []), ...(e.content.questions ?? []).flatMap((q) => [q.section ?? "", q.explain ?? ""]), ...e.marks!.map((m) => m.explain)];
    for (const s of shown) assert.ok(!uz.test(s.replace(/“[^”]*”/g, "")), `${t.id}: ${s}`);
  }
});
