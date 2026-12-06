import { getTr } from "@/i18n/server";
import { withContext } from "./db";
import { getContext } from "./auth";
import { can, type Action } from "./access";
import { IMAGE_TYPES, MAX_UPLOAD_BYTES, MAX_UPLOAD_MB, putObject } from "./storage";

/** Stores one uploaded image for the chapter this request is for and returns its address. */
export async function handleImageUpload(req: Request, action: Action, opts: { library?: boolean } = {}): Promise<Response> {
  const ctx = await getContext();
  const tr = await getTr();
  const person = ctx?.session?.person;
  if (!ctx || !person || !can(ctx.viewer, action)) return Response.json({ error: tr("upload.not_allowed") }, { status: 403 });
  const file = (await req.formData()).get("file");
  if (!(file instanceof File)) return Response.json({ error: tr("upload.no_file_received") }, { status: 400 });
  const ext = IMAGE_TYPES[file.type];
  if (!ext) return Response.json({ error: tr("upload.only_png_jpg_webp_and_gif_pictures") }, { status: 400 });
  if (file.size > MAX_UPLOAD_BYTES) return Response.json({ error: tr("upload.pictures_must_be_mb_or_smaller", [MAX_UPLOAD_MB]) }, { status: 400 });
  const id = crypto.randomUUID();
  const key = `${ctx.chapter.id}/${id}.${ext}`;
  await putObject(key, new Uint8Array(await file.arrayBuffer()), file.type);
  await withContext({ chapterId: ctx.chapter.id, personId: person.id }, (tx) =>
    tx`insert into assets (id, chapter_id, filename, content_type, size, storage_key, created_by, in_library)
       values (${id}, ${ctx.chapter.id}, ${file.name.slice(0, 200)}, ${file.type}, ${file.size}, ${key}, ${person.id}, ${opts.library ?? false})`,
  );
  return Response.json({ url: `/files/${id}.${ext}` });
}
