// Grammatika darslarini yig'adi: content/lessons/*.txt -> content/lessons.json. Ishga tushirish: node scripts/build-lessons.mjs [--check]
//
// Yozilish tartibi (o'zbekchasi | inglizchasi):
//   @a1-04-g                        grammatika testining ID'si
//   H qiziqtiruvchi savol | savol   keyingi qatorda variantlar, birinchisi to'g'ri:  > to'g'ri | xato | xato ~ sababi | sababi
//   + s:He + h:doesn't + v:work => He *doesn't* _work_. = tarjimasi     formula. Boshida + darak, - inkor, ? so'roq yoki #Nomi/Name:
//       s: ega, h: yordamchi so'z, v: fe'l, o: qolgani. Misolda *yordamchi* va _fe'l_ ajratib ko'rsatiladi
//   u qachon | when => misol = tarjimasi
//   x xato gap => to'g'ri gap ~ sababi | sababi
//   b o'zbekcha = inglizcha gap [/ boshqa to'g'ri tartib] + ortiqcha so'z    so'zlardan gap tuzish
//   s gapirish uchun savol | savol => namuna javob
//   y YouTube ID | nomi | kanal | tili
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const bad = [], fail = (where, what) => bad.push(`${where}: ${what}`);
const hash = (s) => parseInt(createHash("sha1").update(s).digest("hex").slice(0, 8), 16);
/** Har safar bir xil chiqadigan aralashtirish */
const mix = (list, seed) => list.map((x, i) => [hash(`${seed}|${i}|${x}`), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
const cut = (s, by) => { const i = s.indexOf(by); return i < 0 ? [s.trim(), ""] : [s.slice(0, i).trim(), s.slice(i + by.length).trim()]; };
const two = (s, where) => { const [uz, en] = cut(s, " | "); if (!uz || !en) fail(where, `ikki tilda emas: ${s}`); return { uz, en }; };
/** Formulada o'zbekcha yozilgan so'zlar */
const WORD = JSON.parse(readFileSync("content/lessons/words.json", "utf8")), used = new Set();
const english = (s) => { const x = s.replace(/[A-Za-z'‘’-]+(?: [a-z'‘’-]+)*/g, (m) => { if (WORD[m]) { used.add(m); return WORD[m]; } return m; }); return x === s ? undefined : x; };
const marks = (s, where) => { for (const c of "*_") if ((s.split(c).length - 1) % 2) fail(where, `${c} juft emas: ${s}`); };
const pair = (s, where) => { const [ex, tr] = cut(s, " = "); if (!ex || !tr) fail(where, `misol yoki tarjima yo'q: ${s}`); marks(ex, where); return { ex, tr }; };

const course = new Set(JSON.parse(readFileSync("content/course.json", "utf8")).tests.filter((t) => /-\d\d-g$/.test(t.id)).map((t) => t.id)), out = {};
for (const level of ["a1", "a2", "b1", "b2", "c1", "c2"]) {
  const file = `content/lessons/${level}.txt`; if (!existsSync(file)) { fail(level, "fayl yo'q"); continue; }
  for (const block of readFileSync(file, "utf8").split(/^@/m).slice(1)) {
    const [id, ...lines] = block.trim().split("\n").map((x) => x.trim()).filter(Boolean), l = { forms: [], uses: [], build: [] };
    if (!course.has(id)) fail(id, "bunday grammatika testi yo'q"); if (out[id]) fail(id, "ikki marta");
    out[id] = l;
    for (const line of lines) {
      const kind = line[0], rest = line.slice(1).trim();
      if (kind === "H") l.hook = { ask: two(rest, id) };
      else if (kind === ">") {
        const [o, why] = cut(rest, " ~ "), options = o.split(" | ").map((x) => x.trim());
        if (options.length !== 3 || new Set(options).size !== 3) fail(id, `variantlar: ${o}`);
        Object.assign(l.hook, { options: mix(options, id), answer: options[0], why: two(why, id) });
      } else if ("+-?#".includes(kind)) {
        const m = kind === "#" ? /^([^:]+): (.+)$/.exec(rest) : [0, "", rest]; if (!m) { fail(id, `formula: ${line}`); continue; }
        const [f, ex] = cut(m[2], " => "), [uz, en = uz] = m[1].split("/").map((x) => x.trim());
        const parts = f.split(" + ").flatMap((p) => { const t = /^([shvo]):(.+)$/.exec(p.trim()); if (!t) { fail(id, `formula bo'lagi: ${p}`); return []; } const e = english(t[2]); return [e ? [t[1], t[2], e] : [t[1], t[2]]]; });
        const p = pair(ex, id); if (!/[*_]/.test(p.ex) && kind !== "#") fail(id, `misolda belgi yo'q: ${ex}`);
        l.forms.push({ ...(kind === "#" ? { tab: { uz, en } } : { sign: kind }), parts, ...p });
      } else if (kind === "u") { const [when, ex] = cut(rest, " => "); l.uses.push({ ...two(when, id), ...pair(ex, id) }); }
      else if (kind === "x") { const [s, why] = cut(rest, " ~ "), [wrong, right] = cut(s, " => "); if (!right || wrong === right) fail(id, `xato gap: ${line}`); l.slip = { wrong, right, why: two(why, id) }; }
      else if (kind === "b") {
        const [uz, r] = cut(rest, " = "), [s, extra] = cut(r, " + "), answers = s.split(" / ").map((x) => x.trim()), words = answers[0].replace(/[.!?]$/, "").split(" "), spare = extra.split(",").map((x) => x.trim()).filter(Boolean);
        for (const a of answers) if ([...a.replace(/[.!?]$/, "").split(" ")].sort().join() !== [...words].sort().join()) fail(id, `boshqa so'zlar: ${a}`);
        if (words.length < 3 || !/[.!?]$/.test(answers[0])) fail(id, `gap: ${line}`);
        if (!spare.length || spare.some((x) => words.some((w) => w.toLowerCase().replace(/,$/, "") === x.toLowerCase()))) fail(id, `ortiqcha so'z: ${line}`);
        l.build.push({ uz, answers, words: mix([...words, ...spare], uz) });
      } else if (kind === "s") { const [ask, sample] = cut(rest, " => "); if (!sample) fail(id, "namuna yo'q"); l.speak = { ...two(ask, id), sample }; }
      else if (kind === "y") { const [v, title, by, lang] = rest.split(" | ").map((x) => x.trim()); if (!/^[\w-]{11}$/.test(v) || !by || !["uz", "en"].includes(lang)) fail(id, `video: ${line}`); l.video = { id: v, title, by, lang }; }
      else fail(id, `tushunarsiz qator: ${line}`);
    }
    if (!l.hook?.answer || l.forms.length < 2 || l.uses.length < 2 || l.uses.length > 3 || !l.slip || l.build.length !== 3 || !l.speak) fail(id, "to'liq emas");
  }
}
for (const id of course) if (!out[id]) fail(id, "dars yo'q");
for (const w of Object.keys(WORD)) if (!used.has(w)) fail("words.json", `ishlatilmagan: ${w}`);
// --tokens: formula bo'laklarini ko'rib chiqish uchun
if (process.argv.includes("--tokens")) console.log([...new Set(Object.values(out).flatMap((l) => l.forms.flatMap((f) => f.parts.map((p) => `${p[1]}${p[2] ? ` => ${p[2]}` : ""}`))))].join("\n"));
if (bad.length) { console.error(`\n${bad.length} ta xato:\n${bad.join("\n")}`); process.exit(1); }
if (!process.argv.includes("--check")) writeFileSync("content/lessons.json", JSON.stringify(out));
console.log(Object.keys(out).length, "dars,", Object.values(out).filter((l) => l.video).length, "video");
