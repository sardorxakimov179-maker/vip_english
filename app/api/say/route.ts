import { authenticate, fail } from "@/lib/auth";
import { AppError, q } from "@/lib/db";
import { sayId, spoken } from "@/lib/lesson";
import { lessonOf } from "@/lib/lessons";
import { mediaResponse, readMedia } from "@/lib/media";

const at = (req: Request, name: string) => new URL(req.url).searchParams.get(name) ?? "";
/** O'qituvchi darsdagi gapni o'z ovozi bilan yozadi. `test`: dars, `id`: shu darsdagi gapning belgisi. */
export async function POST(req: Request) {
  try {
    const me = await authenticate(req);
    if (me.role !== "teacher") throw new AppError("Ruxsat yo'q.", 403);
    const { mime, data } = await readMedia(req), id = at(req, "id");
    const [t] = await q("select id,lesson from tests where id=$1 and skill='grammar' and status<>'deleted'", [at(req, "test")]), l = t && lessonOf(t as never);
    if (!l || !spoken(l).some((s) => sayId(s) === id)) throw new AppError("Bu gap darsda yo'q. Avval darsni saqlang.", 404);
    await q("insert into voices(id,mime,data) values($1,$2,$3) on conflict(id) do update set mime=$2,data=$3,at=now()", [id, mime, data]);
    return Response.json({});
  } catch (e) { return fail(e); }
}
export async function GET(req: Request) {
  try {
    await authenticate(req);
    const [r] = await q("select mime,data from voices where id=$1", [at(req, "id")]);
    const res = mediaResponse(r as never);
    res.headers.set("cache-control", "private, no-cache"); // qayta yozilsa, yangisi darhol eshitilsin
    return res;
  } catch (e) { return fail(e); }
}
