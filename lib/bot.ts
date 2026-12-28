import { createHash, randomInt } from "node:crypto";
import { q } from "./db";
import { dayMonth, say, type Lang, type Vars } from "./i18n";
import { tg, webhookSecret } from "./telegram";

const meta = async (key: string): Promise<string | undefined> => (await q("select value from meta where key=$1", [key]))[0]?.value;
const setMeta = (key: string, value: string) =>
  q("insert into meta values($1,$2) on conflict(key) do update set value=$2", [key, value]);

/** O'qituvchi ilovani ochganda bot o'zini sozlaydi: webhook, menyu tugmasi va bot nomi. */
export async function ensureBot(url: string): Promise<string | undefined> {
  const token = process.env.BOT_TOKEN;
  if (!token || !url.startsWith("https")) return meta("bot_username");
  const mark = createHash("sha256").update(`${token}|${url}|1`).digest("hex");
  if ((await meta("bot_setup")) !== mark) {
    try {
      const me = await tg<{ username: string }>("getMe", {});
      await tg("setWebhook", { url: `${url}/api/telegram`, secret_token: webhookSecret(token), allowed_updates: ["message"] });
      await tg("setChatMenuButton", { menu_button: { type: "web_app", text: "Ilova", web_app: { url } } });
      await setMeta("bot_username", me.username);
      await setMeta("bot_setup", mark);
    } catch (e) { console.error("Bot sozlanmadi:", (e as Error).message); }
  }
  return meta("bot_username");
}

const LOGO = "1"; // public/logo.jpg almashtirilsa, shu sonni oshiring
/** Bot rasmini bir marta qo'yadi. Keyin qo'lda almashtirilgan rasmga tegmaydi. */
export async function ensurePhoto(url: string) {
  const today = new Date().toISOString().slice(0, 10), done = await meta("bot_photo");
  if (!process.env.BOT_TOKEN || !url.startsWith("https") || done === LOGO || done === `${LOGO} ${today}`) return;
  await setMeta("bot_photo", `${LOGO} ${today}`); // yiqilsa, ertaga yana uriniladi
  try {
    const form = new FormData();
    form.set("photo", JSON.stringify({ type: "static", photo: "attach://logo" }));
    form.set("logo", await (await fetch(`${url}/logo.jpg`)).blob(), "logo.jpg");
    await tg("setMyProfilePhoto", form);
    await setMeta("bot_photo", LOGO);
  } catch (e) { console.error("Bot rasmi qo'yilmadi:", (e as Error).message); }
}

export function newCode() {
  const abc = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 8 }, () => abc[randomInt(abc.length)]).join("");
}

export async function joinGroup(userId: string | number, code: string): Promise<string | null> {
  const [g] = await q("select id,name from groups where code=$1", [code.trim().toUpperCase()]);
  if (!g) return null;
  await q("insert into members values($1,$2) on conflict do nothing", [g.id, userId]);
  return g.name;
}

/* ---------- xabarlar ---------- */

/** Bot xabaridagi matn: tanlangan tilda, qiymatlari HTML uchun xavfsiz */
export const html = (lang: Lang, text: string, v: Vars = {}) =>
  say(lang, text, Object.fromEntries(Object.entries(v).map(([k, x]) => [k, String(x).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")])));

export type Sticker = "salom" | "zor" | "chempion";
export interface Msg { text: string; sticker?: Sticker; party?: boolean }
const STICKERS = "1"; // public/stickers dagi fayllar almashtirilsa, shu sonni oshiring
const PARTY = "5046509860389126442"; // Telegram'ning konfetti effekti

/** Telegram rad etgan bo'lsa, boshqa yo'l sinaladi. Bot bloklangan bo'lsa foydasi yo'q, internet uzilganda esa xabar ikki marta borib qolishi mumkin: unda takrorlanmaydi. */
const refused = (e: unknown) => { if (!/^Telegram (?!.*(Forbidden|chat not found))/.test((e as Error).message)) throw e; };

/** O'zimizning animatsion stiker. Birinchi marta fayl yuklanadi, keyin Telegram bergan file_id ishlatiladi. */
async function sendSticker(chat: string | number, name: Sticker, url: string) {
  const key = `sticker_${name}`, base = { chat_id: chat, disable_notification: true }, id = (await meta(key))?.split(" ");
  if (id?.[0] === STICKERS) try { await tg("sendSticker", { ...base, sticker: id[1] }); return; } catch (e) { refused(e); } // bot almashgan bo'lsa, qayta yuklanadi
  const form = new FormData(), file = await fetch(`${url}/stickers/${name}.tgs`);
  if (!file.ok) throw new Error(`Stiker topilmadi: ${name}`);
  for (const [k, v] of Object.entries(base)) form.set(k, String(v));
  form.set("sticker", new Blob([await file.arrayBuffer()], { type: "application/x-tgsticker" }), `${name}.tgs`);
  const r = await tg<{ sticker?: { file_id?: string } }>("sendSticker", form);
  if (r.sticker?.file_id) await setMeta(key, `${STICKERS} ${r.sticker.file_id}`);
}

/** Xabar yuborilmasa ham asosiy amal to'xtamaydi (masalan, foydalanuvchi botni bloklagan). Stiker yoki effekt o'tmasa, matnning o'zi boradi. */
export async function notify(chat: string | number, msg: string | Msg, url: string, lang: Lang) {
  const { text, sticker, party } = typeof msg === "string" ? { text: msg } as Msg : msg, open = url.startsWith("https");
  if (sticker && open) await sendSticker(chat, sticker, url).catch((e) => console.error((e as Error).message));
  const body = { chat_id: chat, text, parse_mode: "HTML", reply_markup: open ? { inline_keyboard: [[{ text: say(lang, "Ilovani ochish"), web_app: { url } }]] } : undefined };
  try {
    if (party) try { await tg("sendMessage", { ...body, message_effect_id: PARTY }); return true; } catch (e) { refused(e); } // effektsiz yuboriladi
    await tg("sendMessage", body);
    return true;
  } catch (e) { console.error((e as Error).message); return false; }
}

/** Har kimga o'z tilida. Telegram sekundiga 30 tadan ortiq xabarni rad etadi, shuning uchun bo'lib-bo'lib yuboriladi. */
export async function notifyAll(ids: string[], make: (lang: Lang, id: string) => string | Msg, url: string) {
  const langs = new Map((await q<{ id: string; lang: Lang }>("select id::text,lang from users where id::text=any($1)", [ids])).map((r) => [r.id, r.lang]));
  for (let i = 0; i < ids.length; i += 20) {
    const part = ids.slice(i, i + 20);
    await Promise.all([...part.map((id) => { const lang = langs.get(id) ?? "uz"; return notify(id, make(lang, id), url, lang); }), new Promise((r) => setTimeout(r, part.length * 45))]);
  }
}

export const recipients = async (a: { group_id: number | null; user_id: string | null }): Promise<string[]> =>
  a.user_id ? [a.user_id] : (await q("select user_id from members where group_id=$1", [a.group_id])).map((r) => r.user_id);

/** Toshkent vaqti: 29-dekabr, 21:00 */
export function fmtDate(d: Date | string, lang: Lang) {
  const t = new Date(new Date(d).getTime() + 5 * 36e5), p = (n: number) => String(n).padStart(2, "0");
  return `${dayMonth(lang, t.getUTCDate(), t.getUTCMonth())}, ${p(t.getUTCHours())}:${p(t.getUTCMinutes())}`;
}
