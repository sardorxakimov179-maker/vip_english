import { appUrl, saveUser, teacherIds } from "@/lib/auth";
import { joinGroup } from "@/lib/bot";
import { notify, secretMatches } from "@/lib/telegram";

export async function POST(req: Request) {
  if (!secretMatches(req.headers.get("x-telegram-bot-api-secret-token"), process.env.BOT_TOKEN ?? ""))
    return new Response(null, { status: 401 });
  try {
    const m = (await req.json())?.message;
    if (m?.chat?.type === "private" && m.from && typeof m.text === "string") {
      const code = m.text.match(/^\/start g_(\w{4,12})$/)?.[1];
      let text = "Assalomu alaykum! VIP English'da uyga vazifalar, IELTS mashqlari va natijalaringiz bir joyda. Boshlash uchun tugmani bosing.";
      if (code && teacherIds().includes(String(m.from.id))) text = "Bu havola o'quvchilar uchun. Uni ularga yuboring: bosib, guruhga qo'shilishadi.";
      else if (code) {
        await saveUser(m.from);
        const group = await joinGroup(m.from.id, code);
        text = group ? `Siz "${group}" guruhiga qo'shildingiz. Uyga vazifalaringiz ilovada.` : "Bu taklif havolasi eskirgan. O'qituvchingizdan yangisini so'rang.";
      } else if (/^\/id\b/.test(m.text)) text = `Telegram ID raqamingiz: ${m.from.id}`;
      await notify(m.chat.id, text, appUrl(req));
    }
  } catch (e) { console.error(e); }
  return Response.json({ ok: true });
}
