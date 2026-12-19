// Database access. Every query against a chapter table goes through
// withContext(), which opens a transaction and tells Postgres which chapter and
// person the request is for. Row-level security (db/schema/0002_isolation.sql)
// then refuses rows from any other chapter.
import postgres from "postgres";

type Sql = ReturnType<typeof postgres>;
export type Tx = postgres.TransactionSql;

const g = globalThis as unknown as { __lianwangSql?: Sql };

export function db(): Sql {
  if (!g.__lianwangSql) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    g.__lianwangSql = postgres(url, { max: 10, onnotice: () => {}, idle_timeout: 20 });
  }
  return g.__lianwangSql;
}

export type Ctx = { chapterId?: string | null; personId?: string | null };

export async function withContext<T>(ctx: Ctx, fn: (tx: Tx) => Promise<T>): Promise<T> {
  const result = await db().begin(async (tx) => {
    await tx`select set_config('app.chapter_id', ${ctx.chapterId ?? ""}, true),
                    set_config('app.person_id', ${ctx.personId ?? ""}, true)`;
    return fn(tx);
  });
  return result as T;
}
