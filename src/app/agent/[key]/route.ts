import { withContext } from "@/lib/db";
import { agentFromKey, AgentError, describe } from "@/lib/agent";

export const dynamic = "force-dynamic";

/** The connection address itself: instructions written for the agent that was handed it. */
export async function GET(_req: Request, { params }: { params: Promise<{ key: string }> }) {
  try {
    const agent = await agentFromKey((await params).key);
    const sections = await withContext({ chapterId: agent.chapter.id, personId: agent.person.id }, (tx) =>
      tx<{ slug: string; name: string }[]>`
        select slug, name from spaces where chapter_id = ${agent.chapter.id} and kind = 'posts' and (not admins_only or ${agent.isAdmin}) order by sort_order`,
    );
    return new Response(describe(agent, [...sections]), { headers: { "Content-Type": "text/markdown; charset=utf-8", "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof AgentError) return Response.json({ error: e.message }, { status: e.status });
    throw e;
  }
}
