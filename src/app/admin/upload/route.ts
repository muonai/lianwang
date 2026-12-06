import { handleImageUpload } from "@/lib/upload";

/** Picture upload for chapter admins: into the site's picture library. */
export const POST = (req: Request) => handleImageUpload(req, "content.edit", { library: true });
