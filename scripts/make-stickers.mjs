// Bot stikerlarini yaratadi: node scripts/make-stickers.mjs -> public/stickers/*.tgs
// Rasm o'zimizniki: logodagi tojli suhbat belgisi. Telegram talabi: 512x512, 60 kadr, 3 soniyagacha, 64 KB gacha, takrorlanadigan;
// matn, rasm, niqob, effekt va gradientli chiziq bo'lmasin. Stiker o'zgartirilsa, lib/bot.ts dagi STICKERS sonini oshiring.
import { mkdirSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const LOGO = "M146 236 Q146 206 172 226 L232 272 Q246 283 256 268 L302 192 Q320 164 338 192 L384 268 Q394 283 408 272 L468 226 Q494 206 494 236 L494 406 Q494 446 454 446 L330 446 L258 506 Q238 521 238 496 L238 446 L186 446 Q146 446 146 406 Z";
const INK = "#1d2470", GOLD = "#f7ab27", COLORS = ["#5f70f7", "#1fa292", "#de5f87", "#ffc83d"];

/* ---------- Lottie bo'laklari ---------- */
const round = (n) => Math.round(n * 100) / 100;
const rgb = (h) => [1, 3, 5].map((i) => Math.round(parseInt(h.slice(i, i + 2), 16) / 2.55) / 100);
const fix = (k) => ({ a: 0, k });
/** Kadrlar: [vaqt, qiymat], orasi silliq */
const move = (...keys) => ({ a: 1, k: keys.map(([t, v], i) => { const s = [v].flat(); return i < keys.length - 1 ? { t, s, o: { x: s.map(() => .4), y: s.map(() => 0) }, i: { x: s.map(() => .6), y: s.map(() => 1) } } : { t, s }; }) });
const val = (v) => (v?.a === undefined ? fix(v) : v);
const group = (nm, it, { a = [0, 0], p = a, s = [100, 100], r = 0, o = 100 } = {}) => ({ ty: "gr", nm, bm: 0, it: [...it, { ty: "tr", nm: "t", a: val(a), p: val(p), s: val(s), r: val(r), o: val(o), sk: fix(0), sa: fix(0) }] });
const fill = (c, o = 100) => ({ ty: "fl", nm: "f", c: fix([...rgb(c), 1]), o: fix(o), r: 1, bm: 0 });
const stroke = (c, w) => ({ ty: "st", nm: "s", c: fix([...rgb(c), 1]), o: fix(100), w: fix(w), lc: 2, lj: 2, bm: 0 });
const shade = (y1, y2, ...cs) => ({ ty: "gf", nm: "g", o: fix(100), r: 1, bm: 0, g: { p: cs.length, k: fix(cs.flatMap((c, i) => [round(i / (cs.length - 1)), ...rgb(c)])) }, s: fix([0, y1]), e: fix([0, y2]), t: 1 });
const oval = (x, y, w, h) => ({ ty: "el", nm: "e", d: 1, p: fix([x, y]), s: fix([w, h]) });

/** SVG yo'li (M, L, Q, Z) -> Lottie egri chizig'i */
function path(d) {
  const v = [], i = [], o = [];
  for (const [, c, n] of d.matchAll(/([MLQZ])([^MLQZ]*)/g)) {
    const [x, y, x2, y2] = n.trim().split(/[\s,]+/).map(Number), k = v.length - 1;
    if (c === "Q") { const [px, py] = v[k]; o[k] = [(x - px) / 1.5, (y - py) / 1.5].map(round); v.push([x2, y2]); i.push([(x - x2) / 1.5, (y - y2) / 1.5].map(round)); o.push([0, 0]); }
    else if (c !== "Z") { v.push([x, y]); i.push([0, 0]); o.push([0, 0]); }
  }
  return { ty: "sh", nm: "p", ks: fix({ c: d.includes("Z"), v, i, o }) };
}
/** Yo'lni nuqtalarga bo'lib, har tomonga `by` ga kengaytiradi: burchaklari yumaloq chiqadi */
function grown(d, by) {
  const p = [];
  for (const [, c, n] of d.matchAll(/([MLQ])([^MLQZ]*)/g)) {
    const [x, y, x2, y2] = n.trim().split(/[\s,]+/).map(Number);
    if (c !== "Q") { p.push([x, y]); continue; }
    const [px, py] = p[p.length - 1];
    for (let k = 1; k <= 8; k++) { const t = k / 8, u = 1 - t; p.push([u * u * px + 2 * u * t * x + t * t * x2, u * u * py + 2 * u * t * y + t * t * y2]); }
  }
  const side = ([ax, ay], [bx, by2]) => { const l = Math.hypot(bx - ax, by2 - ay); return [(by2 - ay) / l, (ax - bx) / l]; };
  const v = p.map((at, k) => { const a = side(p.at(k - 1), at), b = side(at, p[(k + 1) % p.length]), m = 1 + a[0] * b[0] + a[1] * b[1]; return [at[0] + by * (a[0] + b[0]) / m, at[1] + by * (a[1] + b[1]) / m].map(round); });
  return { ty: "sh", nm: "p", ks: fix({ c: true, v, i: v.map(() => [0, 0]), o: v.map(() => [0, 0]) }) };
}

/* ---------- qahramon ---------- */
const line = (d, c, w) => [path(d), stroke(c, w)];
/** Ko'z yumib-ochish: `at` kadrda */
const blink = (at) => move([0, [100, 100]], [at, [100, 100]], [at + 5, [100, 8]], [at + 10, [100, 100]]);
const eyes = (at) => [262, 378].map((x) => group("ko'z", [group("yaltiroq", [oval(x + 5, 326, 11, 13), fill("#ffffff")]), group("qora", [oval(x, 336, 36, 48), fill(INK)])], { a: [x, 336], s: blink(at) }));
const smiling = () => [262, 378].map((x) => group("kulgan ko'z", line(`M${x - 22} 344 Q${x} 310 ${x + 22} 344`, INK, 15)));
const smile = () => group("og'iz", line("M282 384 Q320 416 358 384", INK, 15));
const laugh = () => group("kulgi", [group("til", [path("M289 415 Q320 392 351 415 Q338 429 320 429 Q302 429 289 415 Z"), fill("#f2707f")]), group("og'iz", [path("M266 378 Q320 392 374 378 Q368 432 320 432 Q272 432 266 378 Z"), fill(INK)])]);
const cheeks = () => group("yonoq", [oval(214, 380, 36, 36), oval(426, 380, 36, 36), fill("#f08a4b", 55)]);
const RIGHT = { up: "M494 372 Q548 350 540 282", wave: "M494 372 Q560 362 574 290", at: [494, 372] }, LEFT = { up: "M146 372 Q92 350 100 282", down: "M146 372 Q100 388 104 432", at: [146, 372] };
/** Qo'l ikki marta chiziladi: ostida oq hoshiya, ustida tilla rang */
const arms = (list, c, w) => list.map(({ d, at, r }) => group("qo'l", line(d, c, w), { a: at, r }));
function hero({ face, hands, ...at }) {
  return group("qahramon", [...face, cheeks(), group("tana", [grown(LOGO, 13), shade(160, 510, "#ffe28a", "#ffc83d", "#f49d14")]), ...arms(hands, GOLD, 30), ...arms(hands, "#ffffff", 56), group("hoshiya", [grown(LOGO, 26), fill("#ffffff")])], { a: [320, 460], ...at });
}

/* ---------- bezak ---------- */
const star = (x, y, size, at, c = "#ffc83d") => group("yulduz", [path("M0 -50 Q8 -8 50 0 Q8 8 0 50 Q-8 8 -50 0 Q-8 -8 0 -50 Z"), fill(c), stroke("#ffffff", 12)].toSpliced(1, 0), {
  p: [x, y], s: move([0, [0, 0]], [at, [0, 0]], [at + 16, [size, size]], [at + 34, [size * .8, size * .8]], [at + 52, [0, 0]]), r: move([at, 0], [at + 52, 90]) });
/** Konfetti: markazdan otilib, tushib ketadi va so'nadi. Boshida ham, oxirida ham ko'rinmaydi, shuning uchun takrorlanishi bilinmaydi. */
const paper = (n, from, end) => Array.from({ length: n }, (_, k) => {
  const a = (-170 + 160 * (k / (n - 1))) * Math.PI / 180, far = 150 + (k * 53) % 90, x = 256 + Math.cos(a) * far * 1.05, y = 230 + Math.sin(a) * far, t = from + (k * 7) % 12;
  return group("qog'oz", [{ ty: "rc", nm: "r", d: 1, p: fix([0, 0]), s: fix([20, 12]), r: fix(3) }, fill(COLORS[k % 4])], {
    p: move([t, [256, 230]], [t + 34, [round(x), round(y)]], [end, [round(x + (x - 256) * .15), round(y + 190)]]), r: move([t, 0], [end, (k % 2 ? -1 : 1) * (260 + k * 30)]), o: move([0, 0], [t, 0], [t + 6, 100], [end - 22, 100], [end, 0]) });
});
const shadow = (s, o = 16) => group("soya", [oval(0, 0, 230, 24), fill("#151b2c", o)], { p: [256, 478], s });
const cup = (at) => group("kubok", [
  group("belgi", [path("M0 -84 Q5 -63 26 -60 Q8 -46 15 -26 Q0 -38 -15 -26 Q-8 -46 -26 -60 Q-5 -63 0 -84 Z"), fill("#ffffff")]),
  group("idish", [path("M-58 -112 L58 -112 Q60 -20 12 0 L10 26 L-10 26 L-12 0 Q-60 -20 -58 -112 Z"), shade(-112, 26, "#fff0a8", "#ffd23f", "#eb9a17")]),
  group("tagi", [path("M-40 26 L40 26 L46 58 L-46 58 Z"), fill("#3a4bd0"), stroke("#3a4bd0", 8)]),
  group("quloq", [path("M-56 -94 Q-98 -96 -88 -58 Q-78 -26 -42 -26"), stroke("#eb9a17", 13)]), group("quloq", [path("M56 -94 Q98 -96 88 -58 Q78 -26 42 -26"), stroke("#eb9a17", 13)]),
  group("hoshiya", [path("M-58 -112 L58 -112 Q60 -20 12 0 L10 26 L40 26 L46 58 L-46 58 L-40 26 L-10 26 L-12 0 Q-60 -20 -58 -112 Z"), fill("#ffffff"), stroke("#ffffff", 32)]),
  group("hoshiya", [path("M-56 -94 Q-98 -96 -88 -58 Q-78 -26 -42 -26"), stroke("#ffffff", 37)]), group("hoshiya", [path("M56 -94 Q98 -96 88 -58 Q78 -26 42 -26"), stroke("#ffffff", 37)]),
], at);

/* ---------- stikerlar ---------- */
const K = 84; // qahramon o'lchami, foizda
const stickers = {
  // Salom: qo'l silkitadi
  salom: [150, [
    hero({ face: [...eyes(96), smile()], hands: [{ d: RIGHT.wave, at: RIGHT.at, r: move([0, 0], [14, 20], [32, -20], [50, 20], [68, -20], [86, 0], [150, 0]) }, { d: LEFT.down, at: LEFT.at }],
      p: move([0, [240, 386]], [38, [240, 374]], [75, [240, 386]], [112, [240, 374]], [150, [240, 386]]), r: move([0, 0], [20, -4], [70, -4], [92, 0], [150, 0]), s: [K, K] }),
    shadow(move([0, [100, 100]], [38, [94, 100]], [75, [100, 100]], [112, [94, 100]], [150, [100, 100]]))]],
  // Zo'r: ikki marta sakraydi, atrofida yulduzlar
  zor: [120, [
    star(82, 118, 62, 14), star(430, 96, 74, 26, "#5f70f7"), star(462, 396, 46, 64), star(48, 408, 48, 52, "#de5f87"),
    hero({ face: [...smiling(), laugh()], hands: [{ d: RIGHT.up, at: RIGHT.at, r: move([0, 0], [15, 20], [30, -8], [60, 0], [75, 20], [90, -8], [120, 0]) }, { d: LEFT.up, at: LEFT.at, r: move([0, 0], [15, -20], [30, 8], [60, 0], [75, -20], [90, 8], [120, 0]) }],
      p: move([0, [256, 398]], [8, [256, 398]], [26, [256, 336]], [44, [256, 398]], [60, [256, 398]], [68, [256, 398]], [86, [256, 336]], [104, [256, 398]], [120, [256, 398]]),
      s: move([0, [K, K]], [8, [K + 7, K - 9]], [24, [K - 4, K + 5]], [44, [K, K]], [50, [K + 6, K - 7]], [60, [K, K]], [68, [K + 7, K - 9]], [84, [K - 4, K + 5]], [104, [K, K]], [110, [K + 6, K - 7]], [120, [K, K]]) }),
    shadow(move([0, [100, 100]], [8, [104, 100]], [26, [66, 100]], [44, [100, 100]], [68, [104, 100]], [86, [66, 100]], [104, [100, 100]], [120, [100, 100]]))]],
  // Chempion: kubokni ko'taradi, konfetti otiladi
  chempion: [180, [
    ...paper(12, 24, 150),
    cup({ p: move([0, [388, 182]], [22, [388, 198]], [44, [390, 152]], [66, [388, 176]], [112, [388, 170]], [150, [388, 182]], [180, [388, 182]]), s: [96, 96], r: move([0, 8], [22, 4], [44, 14], [66, 8], [112, 11], [150, 8], [180, 8]) }),
    hero({ face: [...smiling(), laugh()], hands: [{ d: RIGHT.up, at: RIGHT.at, r: move([0, 0], [22, 5], [44, -8], [66, 0], [180, 0]) }, { d: LEFT.up, at: LEFT.at, r: move([0, 0], [30, -14], [60, 10], [90, -14], [120, 10], [150, 0], [180, 0]) }],
      p: move([0, [216, 410]], [22, [216, 414]], [44, [216, 392]], [66, [216, 410]], [112, [216, 402]], [150, [216, 410]], [180, [216, 410]]), s: move([0, [74, 74]], [22, [78, 69]], [44, [72, 78]], [66, [74, 74]], [180, [74, 74]]), r: move([0, -4], [44, -8], [80, -4], [112, -6], [180, -4]) }),
    shadow([92, 100])]],
};

mkdirSync("public/stickers", { recursive: true });
for (const [name, [op, shapes]] of Object.entries(stickers)) {
  const layer = { ddd: 0, ind: 1, ty: 4, nm: name, sr: 1, ks: { o: fix(100), r: fix(0), p: fix([0, 0, 0]), a: fix([0, 0, 0]), s: fix([100, 100, 100]) }, ao: 0, shapes, ip: 0, op, st: 0, bm: 0 };
  const file = gzipSync(JSON.stringify({ tgs: 1, v: "5.5.2", fr: 60, ip: 0, op, w: 512, h: 512, nm: name, ddd: 0, assets: [], layers: [layer] }), { level: 9 });
  if (file.length > 64 * 1024 || op > 180) throw new Error(`${name}: ${file.length} bayt, ${op} kadr`);
  writeFileSync(`public/stickers/${name}.tgs`, file);
  console.log(name, `${op / 60}s`, `${(file.length / 1024).toFixed(1)} KB`);
}
