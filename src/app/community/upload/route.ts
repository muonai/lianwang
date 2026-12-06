import { handleImageUpload } from "@/lib/upload";

/** Photo upload for members writing a post. */
export const POST = (req: Request) => handleImageUpload(req, "community.post");
