import { appUrl, saveUser, teacherIds } from "@/lib/auth";
import { html, joinGroup, notify, type Msg } from "@/lib/bot";
import { q } from "@/lib/db";
import type { Lang } from "@/lib/i18n";
import { secretMatches } from "@/lib/telegram";

export async function POST(req: Request) {
  if (!secretMatches(req.headers.get("x-telegram-bot-api-secret-token"), process.env.BOT_TOKEN ?? ""))
    return new Response(null, { status: 401 });
  try {
    const m = (await req.json())?.message;
    if (m?.chat?.type === "private" && m.from && typeof m.text === "string") {
      const code = m.text.match(/^\/start g_(\w{4,12})$/)?.[1], teacher = teacherIds().includes(String(m.from.id));
      const lang: Lang = (await q("select lang from users where id=$1", [m.from.id]).catch(() => []))[0]?.lang ?? "uz";
      let msg: Msg = { text: html(lang, "👋 <b>Assalomu alaykum!</b>\n\nVIP English'da uyga vazifalar, IELTS mashqlari, so'z o'yini va natijalaringiz bir joyda. Boshlash uchun tugmani bosing."), ...(m.text.startsWith("/start") ? { sticker: "salom" } : {}) };
      if (code && teacher) msg = { text: html(lang, "Bu havola o'quvchilar uchun. Uni ularga yuboring: bosib, guruhga qo'shilishadi.") };
      else if (code) {
        await saveUser(m.from);
        const group = await joinGroup(m.from.id, code);
        msg = group ? { sticker: "salom", text: html(lang, "🎉 Siz <b>{group}</b> guruhiga qo'shildingiz. Uyga vazifalaringiz ilovada.", { group }) } : { text: html(lang, "Bu taklif havolasi eskirgan. O'qituvchingizdan yangisini so'rang.") };
      } else if (/^\/id\b/.test(m.text)) msg = { text: html(lang, "Telegram ID raqamingiz: {id}", { id: m.from.id }) };
      await notify(m.chat.id, msg, appUrl(req), lang);
    }
  } catch (e) { console.error(e); }
  return Response.json({ ok: true });
}
