import { handleImageUpload } from "@/lib/upload";

/** Image upload for chapter admins editing pages. */
export const POST = (req: Request) => handleImageUpload(req, "content.edit");
