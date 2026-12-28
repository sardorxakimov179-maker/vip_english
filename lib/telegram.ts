import { createHmac, timingSafeEqual } from "node:crypto";

export interface TgUser { id: number; first_name: string; last_name?: string; username?: string }

const eq = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/** Telegram initData imzosini tekshiradi. Noto'g'ri bo'lsa null. */
export function verifyInitData(initData: string, token: string, now = Date.now()): TgUser | null {
  const p = new URLSearchParams(initData);
  const hash = p.get("hash");
  if (!hash || !token) return null;
  p.delete("hash");
  const check = [...p.entries()].map(([k, v]) => `${k}=${v}`).sort().join("\n");
  const secret = createHmac("sha256", "WebAppData").update(token).digest();
  if (!eq(createHmac("sha256", secret).update(check).digest("hex"), hash)) return null;
  const age = now / 1000 - Number(p.get("auth_date"));
  if (!(age > -300 && age < 86400)) return null;
  try {
    const u = JSON.parse(p.get("user") ?? "");
    return Number.isSafeInteger(u?.id) ? u : null;
  } catch { return null; }
}

/** Webhook maxfiy so'zi tokendan hosil qilinadi, alohida sozlash shart emas. */
export const webhookSecret = (token: string) =>
  createHmac("sha256", token).update("vip-english-webhook").digest("hex");
export const secretMatches = (given: string | null, token: string) =>
  !!token && !!given && eq(given, webhookSecret(token));

export async function tg<T = unknown>(method: string, body: object | FormData): Promise<T> {
  const r = await fetch(`https://api.telegram.org/bot${process.env.BOT_TOKEN}/${method}`, {
    method: "POST", ...(body instanceof FormData ? { body } : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(10000),
  });
  const j = await r.json();
  if (!j.ok) throw new Error(`Telegram ${method}: ${j.description}`);
  return j.result;
}

export const appButton = (url: string, text = "Ilovani ochish") =>
  ({ inline_keyboard: [[{ text, web_app: { url } }]] });

/** Xabar yuborilmasa ham asosiy amal to'xtamaydi (masalan, foydalanuvchi botni bloklagan). */
export async function notify(chatId: string | number, text: string, url: string) {
  try {
    await tg("sendMessage", { chat_id: chatId, text, reply_markup: url.startsWith("https") ? appButton(url) : undefined });
    return true;
  } catch (e) { console.error((e as Error).message); return false; }
}
