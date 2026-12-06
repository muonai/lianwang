export function Notice({ error, notice }: { error?: string; notice?: string }) {
  if (!error && !notice) return null;
  return (
    <div role={error ? "alert" : "status"} className={`notice ${error ? "notice-err" : "notice-ok"} mb-4`}>
      {error ?? notice}
    </div>
  );
}

/** Reads ?error= and ?notice= as plain strings. */
export function flash(sp: Record<string, string | string[] | undefined>) {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  return { error: one(sp.error), notice: one(sp.notice) };
}
