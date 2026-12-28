import { createHash, randomInt } from "node:crypto";
import { q } from "./db";
import { notify, tg, webhookSecret } from "./telegram";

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

export async function notifyAll(ids: string[], text: string, url: string) {
  for (let i = 0; i < ids.length; i += 20) await Promise.all(ids.slice(i, i + 20).map((id) => notify(id, text, url)));
}

export const recipients = async (a: { group_id: number | null; user_id: string | null }): Promise<string[]> =>
  a.user_id ? [a.user_id] : (await q("select user_id from members where group_id=$1", [a.group_id])).map((r) => r.user_id);

export const fmtDate = (d: Date | string) => new Intl.DateTimeFormat("ru-RU", {
  timeZone: "Asia/Tashkent", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(d));
