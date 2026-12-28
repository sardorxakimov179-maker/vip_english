import { authenticate, fail } from "@/lib/auth";
import { AppError, q } from "@/lib/db";
import { mediaResponse, readMedia } from "@/lib/media";

const testId = (req: Request) => new URL(req.url).searchParams.get("test") ?? "";
/** O'qituvchi o'z Listening testiga audio yuklaydi */
export async function POST(req: Request) {
  try {
    const me = await authenticate(req);
    if (me.role !== "teacher") throw new AppError("Ruxsat yo'q.", 403);
    const { mime, data } = await readMedia(req);
    const r = await q(`insert into audio select id,$2,$3 from tests where id=$1 and skill='listening'
      on conflict(test_id) do update set mime=$2,data=$3 returning test_id`, [testId(req), mime, data]);
    if (!r.length) throw new AppError("Test topilmadi.", 404);
    await q(`update tests set content=content||'{"audio":"db"}',edited=(source='seed') where id=$1`, [testId(req)]);
    return Response.json({});
  } catch (e) { return fail(e); }
}
export async function GET(req: Request) {
  try {
    const me = await authenticate(req);
    const [r] = await q(`select mime,data from audio where test_id=$1 and ($2 or exists(select 1 from attempts where test_id=$1 and user_id=$3))`,
      [testId(req), me.role === "teacher", me.id]);
    return mediaResponse(r);
  } catch (e) { return fail(e); }
}
