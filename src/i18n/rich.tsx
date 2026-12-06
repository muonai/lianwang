import { Fragment, type ReactNode } from "react";
import type { Tr } from "./core";

/**
 * A translated sentence with a link or other element inside it. The text has {0}, {1} where
 * the elements go, so each language can put them where its grammar wants them:
 *   rich(tr, "site.sign_in_to_see_who", [<a href="/signin">{tr("common.sign_in")}</a>])
 */
export function rich(tr: Tr, key: string, parts: ReactNode[]): ReactNode[] {
  const marked = tr(key, parts.map((_, i) => `\u0000${i}\u0000`));
  return marked.split(/\u0000(\d+)\u0000/).map((piece, i) => (i % 2 ? <Fragment key={i}>{parts[Number(piece)]}</Fragment> : piece));
}
