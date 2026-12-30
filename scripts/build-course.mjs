// 12 haftalik dasturni yig'adi: content/course/*.txt -> content/course.json, content/words.json va content/names.json (hafta, unit va testlarning inglizcha nomlari)
// Ishga tushirish: node scripts/build-course.mjs [--check]   Xato topilsa, sababini aytib to'xtaydi.
//
// Yozilish tartibi:
//   # 1 | Hafta nomi | Week title
//   @G Mavzu | Topic   o'zbekcha tushuntirish, `--`, inglizchasi, `--`, savollar
//   @R Nomi | daqiqa   matn, `--`, savollar
//   @L Nomi | daqiqa   "ovoz: gap" qatorlari, `--`, savollar
//   @W Nomi | so'z | daqiqa   topshiriq (jadval: `| a | b |`), `--`, namuna javob
//   @S Nomi | soniya [| tayyorgarlik]   kartochka matni (bo'lsa), `? savol`
//   @U Unit nomi | Unit title   so'z|tarjima|misol
// Savollar:  ? savol | to'g'ri | xato | xato ~ izoh     T gap | True, False yoki Not Given ~ izoh     = gap ___ | javob / javob ~ izoh
// Reading va Listening'da izoh matndagi bir necha so'z: o'sha gap to'liq ko'rsatiladi.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"], VOICES = /^(alice|emma|isabella|lily|daniel|george|lewis): /;
const bad = [], fail = (where, what) => bad.push(`${where}: ${what}`);
const hash = (s) => parseInt(createHash("sha1").update(s).digest("hex").slice(0, 8), 16);
/** Har safar bir xil chiqadigan aralashtirish */
const mix = (list, seed) => list.map((x, i) => [hash(`${seed}|${i}|${typeof x === "string" ? x : JSON.stringify(x)}`), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
const words = (s) => s.trim().split(/\s+/).length;
const plain = (s) => s.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, " ");
const sentences = (t) => t.replace(/\n+/g, " ").match(/[^.!?]+[.!?]+["”']?|[^.!?]+$/g)?.map((x) => x.trim()) ?? [];
const TFN = ["True", "False", "Not Given"];

function question(line, where, text) {
  const kind = line[0], [body, note = ""] = line.slice(2).split(/\s+~\s+/), [prompt, ...rest] = body.split(/\s+\|\s+/).map((x) => x.trim());
  let q;
  if (kind === "?") { q = { prompt, options: mix(rest, prompt), answer: [rest[0]] }; if (rest.length < 3 || new Set(rest).size < rest.length) fail(where, `variantlar: ${line}`); }
  else if (kind === "T") { q = { prompt, options: TFN, answer: [rest[0]] }; if (!TFN.includes(rest[0])) fail(where, `True/False: ${line}`); }
  else if (kind === "=") { q = { prompt, answer: (rest[0] ?? "").split(/\s+\/\s+/).filter(Boolean) }; if (!q.answer.length || rest.length !== 1) fail(where, `javob: ${line}`); if (!prompt.includes("___") && !prompt.endsWith("?")) fail(where, `___ yo'q: ${line}`); }
  else { fail(where, `tushunarsiz qator: ${line}`); return null; }
  if (text !== undefined) {
    if (note) { const s = sentences(text).find((x) => plain(x).includes(plain(note))); if (!s) fail(where, `izoh matnda yo'q: ${note}`); q.explain = s ? `“${s.replace(/^["“]|["”]$/g, "")}”` : note; }
    else if (rest[0] !== "Not Given") fail(where, `izoh yo'q: ${line}`);
    if (kind === "=" && !q.answer.some((a) => plain(text).includes(plain(a)))) fail(where, `javob matnda yo'q: ${line}`);
  } else q.explain = note || (prompt.includes("___") ? prompt.replace(/\s*\([^)]*\)\s*$/, "").replace("___", q.answer[0]) : "");
  return q;
}
const ASK = { "?": "To'g'ri javobni tanlang.", "=": "Bo'sh joyni to'ldiring.", T: "Matnga mos bo'lsa True, zid bo'lsa False, matnda aytilmagan bo'lsa Not Given ni tanlang.", TF: "Matnga mos bo'lsa True, mos bo'lmasa False ni tanlang." };
function questions(lines, where, text) {
  const l = lines.filter(Boolean), out = [], kinds = [];
  for (const x of l) { const q = question(x, where, text); if (q) { out.push(q); kinds.push(x[0]); } }
  const twoWay = !out.some((q, i) => kinds[i] === "T" && q.answer[0] === "Not Given");
  out.forEach((q, i) => {
    if (kinds[i] === "T" && twoWay) q.options = TFN.slice(0, 2);
    if (i && kinds[i] === kinds[i - 1]) return;
    let j = i; while (kinds[j + 1] === kinds[i]) j++;
    const one = kinds[i] === "=" && text !== undefined && q.answer.every((a) => words(a) === 1);
    q.section = `${i + 1}${j > i ? `–${j + 1}-savollar` : "-savol"}. ${kinds[i] === "T" && twoWay ? ASK.TF : one && out.slice(i, j + 1).every((x) => x.answer.every((a) => words(a) === 1)) ? "Bitta so'z yoki raqam yozing." : ASK[kinds[i]]}`;
  });
  return out;
}
/** O'zbekcha nomli testlarning inglizchasi */
const titles = [];
const cut = (lines) => lines.join("\n").split(/^--$/m).map((x) => x.trim());

function level(cefr, src) {
  const weeks = [], units = [];
  for (const part of src.split(/^# /m).slice(1)) {
    const [head, ...body] = part.split("\n"), [n, uz, en] = head.split("|").map((x) => x.trim()), id = `${cefr.toLowerCase()}-${n.padStart(2, "0")}`, w = { n: +n, uz, en, tests: [], units: [] };
    if (!uz || !en) fail(id, "hafta nomi");
    for (const block of body.join("\n").split(/^@/m).slice(1)) {
      const [first, ...lines] = block.replace(/\s+$/, "").split("\n"), kind = first[0], args = first.slice(2).split("|").map((x) => x.trim()), title = args[0], where = `${id}-${kind}`;
      const add = (skill, minutes, content) => w.tests.push({ id: `${id}-${kind.toLowerCase()}`, title, skill, cefr, minutes: +minutes, ...content });
      if (kind === "U") {
        const list = lines.filter(Boolean).map((x) => { const [word, t, example] = x.split("|").map((y) => y?.trim()); if (!example || !plain(example).includes(plain(word))) fail(where, `misolda so'z yo'q: ${x}`); return { word, uz: t, example }; });
        const u = { title, en: args[1], words: list }; w.units.push(u); if (!args[1]) fail(where, "unit nomi"); continue;
      }
      const [a, b, c] = cut(lines);
      if (kind === "G") { titles.push([where, title, args[1]]); if (!args[1]) fail(where, "mavzuning inglizchasi"); add("grammar", 15, { passage: a, passageEn: b, questions: questions(c?.split("\n") ?? [], where) }); }
      else if (kind === "R") add("reading", args[1], { passage: a, questions: questions(b.split("\n"), where, a) });
      else if (kind === "L") {
        const script = a.split("\n").filter(Boolean).map((x) => { const m = VOICES.exec(x); if (!m) fail(where, `ovoz: ${x.slice(0, 40)}`); return [m?.[1], x.slice(m?.[0].length)]; });
        add("listening", args[1], { script, questions: questions(b.split("\n"), where, script.map((s) => s[1]).join("\n")) });
      } else if (kind === "W") {
        const rows = a.split("\n").filter((x) => x.startsWith("|")).map((x) => x.split("|").slice(1, -1).map((y) => y.trim())), text = a.split("\n").filter((x) => !x.startsWith("|")).join("\n").replace(/\n{3,}/g, "\n\n").trim();
        const cap = /^Table: (.+)$/m.exec(text);
        add("writing", args[2], { task: rows.length ? 1 : 2, minWords: +args[1], prompt: text.replace(/^Table: .+\n*/m, "").trim(), ...(rows.length ? { table: { caption: cap?.[1] ?? "", head: rows[0], rows: rows.slice(1) } } : {}), model: b });
        if (!b || words(b) < +args[1]) fail(where, `namuna ${b ? words(b) : 0} so'z, kerak ${args[1]}`);
      } else if (kind === "S") {
        const qs = a.split("\n").filter((x) => x.startsWith("? ")).map((x) => ({ prompt: x.slice(2), seconds: +args[1], ...(args[2] ? { prep: +args[2] } : {}) })), cue = a.split("\n").filter((x) => !x.startsWith("? ")).join("\n").trim();
        add("speaking", Math.max(4, Math.ceil(qs.length * (+args[1] + (+args[2] || 0) + 20) / 60)), { part: cue ? 2 : 1, ...(cue ? { cue } : {}), questions: qs }); if (!qs.length) fail(where, "savol yo'q");
      } else fail(where, "tushunarsiz bo'lim");
      const t = w.tests.at(-1), min = { grammar: 10, reading: 6, listening: 5 }[t.skill];
      if (min && t.questions.length < min) fail(where, `${t.questions.length} ta savol`);
      if (t.questions?.some((q) => !q)) fail(where, "bo'sh savol");
    }
    for (const s of ["grammar", "reading", "listening", "writing", "speaking"]) if (w.tests.filter((t) => t.skill === s).length !== 1) fail(id, `${s} yo'q yoki ortiq`);
    if (w.units.length !== 2) fail(id, `${w.units.length} ta unit`);
    weeks.push(w); units.push(...w.units);
  }
  return weeks;
}

/** Bo'sh joyli gap: misol gapdagi so'z olib tashlanadi, variantlar shu unitdan */
function gaps(list, n, seed) {
  return mix(list, seed).slice(0, n).map((w) => {
    const at = plain(w.example).indexOf(plain(w.word)), shape = (x) => x.uz.split(" ").at(-1).slice(-3);
    const near = mix(list.filter((x) => x.word !== w.word), w.word), others = [...near.filter((x) => shape(x) === shape(w)), ...near.filter((x) => shape(x) !== shape(w))].slice(0, 3).map((x) => x.word);
    return { prompt: `${w.example.slice(0, at)}___${w.example.slice(at + w.word.length)} (${w.uz})`, options: mix([w.word, ...others], `v${w.word}`), answer: [w.word], explain: w.example };
  });
}
const typed = (list, n, seed) => mix(list, seed).slice(0, n).map((w) => ({ prompt: `${w.uz} = ?`, answer: [w.word], explain: w.example }));
const part = (qs, from, text) => qs.map((q, i) => ({ ...Object.fromEntries(Object.entries(q).filter(([k]) => k !== "section")), ...(i ? {} : { section: `${from}–${from + qs.length - 1}-savollar. ${text}` }) }));

const old = JSON.parse(readFileSync("content/words-base.json", "utf8")), out = { weeks: [], tests: [] }, allUnits = [...old], seen = new Map(old.flatMap((u) => u.words.map((w) => [plain(w.word), u.id]))), dropped = [];
for (const cefr of LEVELS) {
  const file = `content/course/${cefr.toLowerCase()}.txt`; if (!existsSync(file)) continue;
  const weeks = level(cefr, readFileSync(file, "utf8")), base = old.filter((u) => u.level === cefr).length, grammar = [], vocab = [];
  weeks.forEach((w, k) => {
    if (w.n !== k + 1) fail(cefr, `${k + 1}-hafta o'rnida ${w.n}`);
    const id = `${cefr.toLowerCase()}-${String(w.n).padStart(2, "0")}`;
    const us = w.units.map((u, i) => {
      const words = u.words.filter((x) => { const k2 = plain(x.word); if (seen.has(k2)) { dropped.push(`${id}: ${x.word} (${seen.get(k2)})`); return false; } seen.set(k2, id); return true; });
      const unit = { id: `${cefr}-${base + k * 2 + i + 1}`, level: cefr, n: k * 2 + i + 1, title: u.title, en: u.en, words }; if (words.length < 15) fail(id, `${u.title}: ${words.length} ta so'z`); allUnits.push(unit); return unit;
    });
    const mine = us.flatMap((u) => u.words), g = w.tests.find((t) => t.skill === "grammar")?.questions ?? [], rest = mine.length > 30 ? mine : mine;
    const v = [...part(gaps(us[0]?.words ?? [], 8, `${id}v`).concat(gaps(us[1]?.words ?? [], 8, `${id}w`)), 1, "Gapga mos so'zni tanlang."), ...part(typed(rest, 6, `${id}y`), 17, "Inglizchasini yozing.")];
    const vt = us.map((u) => u.title).join(", "), qt = `${w.n}-hafta testi`; titles.push([id, vt, us.map((u) => u.en).join(", ")], [id, qt, `Week ${w.n} test`]);
    w.tests.push({ id: `${id}-v`, title: vt, skill: "vocabulary", cefr, minutes: 10, questions: v });
    // Haftalik test: shu hafta grammatikasi, o'tgan haftadan takror va so'zlar. Savollar tartibi boshqacha.
    const again = grammar.length ? mix(grammar.slice(-20), `${id}a`).slice(0, 4) : [], gq = [...mix(g.filter((q) => q.options), `${id}g`).slice(0, 6), ...again.filter((q) => q.options)];
    const wq = [...gaps(mix(mine, `${id}m`), 6, `${id}n`), ...(vocab.length ? gaps(mix(vocab.slice(-40), `${id}o`), 2, `${id}p`) : [])];
    w.tests.push({ id: `${id}-q`, title: qt, skill: "grammar", cefr, minutes: 12, questions: [...part(gq, 1, ASK["?"]), ...part(wq, gq.length + 1, "Gapga mos so'zni tanlang."), ...part(typed(mix(mine, `${id}r`), 4, `${id}s`), gq.length + wq.length + 1, "Inglizchasini yozing.")] });
    grammar.push(...g.filter((q) => q.options)); vocab.push(...mine);
    out.weeks.push({ level: cefr, n: w.n, uz: w.uz, en: w.en, units: us.map((u) => u.id) });
    const order = ["grammar", "vocabulary", "reading", "listening", "speaking", "writing"];
    out.tests.push(...w.tests.sort((a, b) => (a.id.endsWith("-q") ? 9 : order.indexOf(a.skill)) - (b.id.endsWith("-q") ? 9 : order.indexOf(b.skill))));
  });
  if (weeks.length === 12) titles.push([cefr, `${cefr} imtihoni`, `${cefr} exam`]);
  if (weeks.length === 12) out.tests.push({ id: `${cefr.toLowerCase()}-exam`, title: `${cefr} imtihoni`, skill: "grammar", cefr, minutes: 40, pick: [24, 16],
    questions: [...part(grammar, 1, ASK["?"]), ...part(gaps(vocab, 120, `${cefr}x`), 1, "Gapga mos so'zni tanlang.")] });
  // Bir darajada ikki so'zning tarjimasi bir xil bo'lsa, savolda ikkala javob ham to'g'ri chiqib qoladi
  const uz = new Map(); for (const u of allUnits.filter((x) => x.level === cefr)) for (const x of u.words) { const k = x.uz.toLowerCase(); if (uz.has(k)) fail(cefr, `bir xil tarjima: ${uz.get(k)} va ${x.word} = ${x.uz}`); uz.set(k, x.word); }
  console.log(cefr, weeks.length, "hafta,", weeks.flatMap((w) => w.tests).length, "test,", vocab.length, "yangi so'z");
}
if (dropped.length) console.log("takror so'zlar tashlab ketildi:", dropped.length, dropped.join("; "));
// Bir xil o'zbekcha nomning inglizchasi ham bir xil bo'lsin: ekranda nom shu lug'atdan tarjima qilinadi
const names = { weeks: Object.fromEntries(LEVELS.map((l) => [l, out.weeks.filter((w) => w.level === l).map((w) => w.uz)])), en: {} };
for (const [where, uz, en] of [...out.weeks.map((w) => [`${w.level} ${w.n}-hafta`, w.uz, w.en]), ...allUnits.filter((u) => u.en).map((u) => [u.id, u.title, u.en]), ...titles]) {
  if (Object.hasOwn(names.en, uz) && names.en[uz] !== en) fail(where, `“${uz}”: ${names.en[uz]} yoki ${en}`); names.en[uz] = en;
}
// Ro'yxatlarda avval dastur unitlari hafta tartibida, keyin qo'shimchalari turadi. `n`: dasturdagi raqami.
const sorted = LEVELS.flatMap((l) => { const list = allUnits.filter((u) => u.level === l); return [...list.filter((u) => u.n), ...list.filter((u) => !u.n)]; });
if (bad.length) { console.error(`\n${bad.length} ta xato:\n${bad.join("\n")}`); process.exit(1); }
if (!process.argv.includes("--check")) { writeFileSync("content/course.json", JSON.stringify(out)); writeFileSync("content/words.json", JSON.stringify(sorted.map(({ en, ...u }) => u))); writeFileSync("content/names.json", JSON.stringify(names)); }
