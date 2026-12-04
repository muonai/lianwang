import type { Tx } from "./db";

export async function audit(
  tx: Tx,
  entry: {
    chapterId: string;
    actorId: string | null;
    actorKind: "member" | "admin" | "platform" | "system";
    action: string;
    target?: string | null;
    detail?: Record<string, unknown>;
  },
) {
  await tx`insert into audit_log (chapter_id, actor_person_id, actor_kind, action, target, detail)
           values (${entry.chapterId}, ${entry.actorId}, ${entry.actorKind}, ${entry.action},
                   ${entry.target ?? null}, ${tx.json((entry.detail ?? {}) as never)})`;
}
