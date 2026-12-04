import { withContext } from "@/lib/db";
import { getChapter } from "@/lib/tenant";
import { getObject } from "@/lib/storage";

/**
 * Serves an uploaded image by its unguessable id. A picture on a shared post is shown
 * on other chapters' sites too, so the lookup goes through the asset_location doorway.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const chapter = await getChapter();
  const id = (await params).id.replace(/\.[a-z]+$/, "");
  if (!chapter || !/^[0-9a-f-]{36}$/i.test(id)) return new Response("not found", { status: 404 });
  const [asset] = await withContext({ chapterId: chapter.id }, (tx) =>
    tx<{ storage_key: string; content_type: string }[]>`select storage_key, content_type from asset_location(${id})`,
  );
  const body = asset ? await getObject(asset.storage_key) : null;
  if (!asset || !body) return new Response("not found", { status: 404 });
  return new Response(Buffer.from(body), {
    headers: { "Content-Type": asset.content_type, "Cache-Control": "public, max-age=31536000, immutable" },
  });
}
