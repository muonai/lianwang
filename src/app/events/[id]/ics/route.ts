import { withContext } from "@/lib/db";
import { isUuid } from "@/lib/community";
import { eventIcs } from "@/lib/ics";
import { getChapter, getHost, urlOn } from "@/lib/tenant";

/** Add to calendar for a public event. No sign-in needed. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const chapter = await getChapter();
  if (!chapter || !isUuid(id)) return new Response("not found", { status: 404 });
  const [event] = await withContext({ chapterId: chapter.id }, (tx) =>
    tx<{ id: string; title: string; starts_at: Date; location: string; summary: string }[]>`
      select id, title, starts_at, location, summary from events
      where chapter_id = ${chapter.id} and id = ${id} and visibility = 'public'`,
  );
  if (!event) return new Response("not found", { status: 404 });
  return eventIcs(event, urlOn(await getHost(), `/events/${id}`));
}
