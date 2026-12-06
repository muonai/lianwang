// Server actions finish with this redirect. Besides going to the next page, it makes
// the browser render the header and menus again, because an action may have changed
// them (signing in, joining, a new space, a new site name). Without it Next.js keeps
// the layout the browser already has.
import { revalidatePath } from "next/cache";
import { redirect as go } from "next/navigation";

export function redirect(url: string): never {
  revalidatePath("/", "layout");
  go(url);
}
