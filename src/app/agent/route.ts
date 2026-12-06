import { getChapter } from "@/lib/tenant";
import { CONNECTION_DAYS } from "@/lib/agent";

export const dynamic = "force-dynamic";

/** What any agent or person finds at /agent: what agent access is, and how a member gets a connection. */
export async function GET() {
  const chapter = await getChapter();
  if (!chapter || chapter.kind !== "chapter") return new Response("not found", { status: 404 });
  return new Response(
    [
      `# ${chapter.name}: agent access`,
      "",
      "Members of this community can connect their own AI agent to it. The agent can read what its person can read",
      "(coming events, posts, news, pages) and prepare things for them; it cannot send or publish anything by itself.",
      "",
      "To connect, a member signs in, opens My profile, then Connect an AI assistant, and gives their agent the",
      `connection address shown there. A connection lasts ${CONNECTION_DAYS} days. That address explains everything else.`,
      "",
    ].join("\n"),
    { headers: { "Content-Type": "text/markdown; charset=utf-8", "Cache-Control": "public, max-age=3600" } },
  );
}
