import { getContext } from "@/lib/auth";
import { can } from "@/lib/access";
import { entriesOf, isBuiltIn } from "@/i18n/core";
import { loadLanguages } from "@/lib/languages";

/**
 * A language as a file, in the shape of src/i18n/locales/<code>.json: to hand to an assistant
 * (the English one), to keep, or to offer to the project so it becomes a built-in language.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  const ctx = await getContext();
  if (!ctx || !can(ctx.viewer, "content.edit")) return new Response("not found", { status: 404 });
  const code = (await params).code.replace(/\.json$/, "");
  const added = await loadLanguages();
  if (!isBuiltIn(code) && !added.some((l) => l.code === code)) return new Response("not found", { status: 404 });
  const sorted = Object.fromEntries(Object.entries(entriesOf(code)).sort(([a], [b]) => (a < b ? -1 : 1)));
  return new Response(JSON.stringify(sorted, null, 2) + "\n", {
    headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="${code}.json"`, "Cache-Control": "no-store" },
  });
}
