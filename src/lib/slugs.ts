import { z } from "zod";
import { msg } from "@/i18n/core";

/** A page's address: letters and digits of any language, hyphens and underscores. */
export const slugSchema = z
  .string()
  .trim()
  .max(80)
  .regex(/^[\p{L}\p{N}][\p{L}\p{N}_-]*$/u, msg("slugs.an_address_may_contain_only_letters_numbers"));

/** Paths taken by the app itself; a page cannot use them. */
export const RESERVED_SLUGS = new Set([
  "admin", "platform", "signin", "signout", "join", "me", "directory", "news", "events", "community", "files", "api", "agent", "seed", "_next",
]);
