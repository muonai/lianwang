import { createHash } from "node:crypto";
import { agentFromKey, AgentError, calendar, prepare, readEvents, readLanguage, readNews, readPage, readPages, readPost, readPosts, readSite, readWaiting } from "@/lib/agent";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ key: string; path: string[] }> };

const fail = (e: unknown) => {
  if (e instanceof AgentError) return Response.json({ error: e.message }, { status: e.status });
  throw e;
};

/** JSON with a fingerprint, so an agent that already has this answer gets "not modified" and nothing else. */
function json(req: Request, data: unknown): Response {
  const body = JSON.stringify(data);
  const etag = `"${createHash("sha256").update(body).digest("base64url").slice(0, 22)}"`;
  const headers = { ETag: etag, "Cache-Control": "private, no-cache" };
  if (req.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });
  return new Response(body, { headers: { ...headers, "Content-Type": "application/json; charset=utf-8" } });
}

export async function GET(req: Request, { params }: Ctx) {
  try {
    const { key, path } = await params;
    const agent = await agentFromKey(key);
    const since = new URL(req.url).searchParams.get("since");
    const [what, id] = path;
    if (path.length > 2) throw new AgentError(404, `Nothing here. Read ${agent.base} for what you can ask.`);
    if (what === "events" && !id) return json(req, await readEvents(agent, since));
    if (what === "calendar.ics" && !id) {
      return new Response(calendar(agent, await readEvents(agent, null)), { headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "private, max-age=900" } });
    }
    if (what === "posts") return json(req, id ? await readPost(agent, id) : await readPosts(agent, since));
    if (what === "news" && !id) return json(req, await readNews(agent, since));
    if (what === "pages") return json(req, id ? await readPage(agent, id) : await readPages(agent));
    if (what === "site" && !id) return json(req, await readSite(agent));
    if (what === "language" && !id) return json(req, await readLanguage(agent, new URL(req.url).searchParams.get("code")));
    if (what === "waiting" && !id) return json(req, await readWaiting(agent));
    throw new AgentError(404, `Nothing here. Read ${agent.base} for what you can ask.`);
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: Request, { params }: Ctx) {
  try {
    const { key, path } = await params;
    const agent = await agentFromKey(key);
    if (path.join("/") !== "prepare") throw new AgentError(404, `Only ${agent.base}/prepare accepts POST.`);
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      throw new AgentError(400, "Send a JSON object with Content-Type: application/json.");
    }
    return Response.json(await prepare(agent, body), { status: 201 });
  } catch (e) {
    return fail(e);
  }
}
