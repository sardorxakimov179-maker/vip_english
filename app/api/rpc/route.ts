import { run } from "@/lib/actions";
import { appUrl, authenticate, fail } from "@/lib/auth";

export const maxDuration = 60;
export async function POST(req: Request) {
  try {
    const me = await authenticate(req);
    const { action, ...input } = await req.json();
    return Response.json((await run(String(action), input, { me, url: appUrl(req) })) ?? null);
  } catch (e) { return fail(e); }
}
