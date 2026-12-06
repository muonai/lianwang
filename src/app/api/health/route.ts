// Used by the keep-awake request and the release smoke test.
// Deliberately does not touch the database, so the database can sleep.
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ ok: true });
}
