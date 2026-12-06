import { withContext } from "@/lib/db";
import { isUuid, listEvents, networkEvents } from "@/lib/community";
import { eventIcs } from "@/lib/ics";
import { getHost, urlOn } from "@/lib/tenant";
import { communityMember, networkViewer } from "../../../member";

/** Add to calendar for a signed-in member: one event as a calendar file. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const member = await communityMember();
  const net = member ? null : await networkViewer();
  const who = member ?? net;
  if (!who || !isUuid(id)) return new Response("not found", { status: 404 });
  const [event] = await withContext({ chapterId: who.chapter.id, personId: who.person.id }, (tx) =>
    member ? listEvents(tx, who.chapter.id, who.person.id, { id }) : networkEvents(tx, { id }),
  );
  if (!event) return new Response("not found", { status: 404 });
  return eventIcs(event, urlOn(await getHost(), `/community/e/${id}`));
}
