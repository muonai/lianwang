"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTr } from "@/i18n/client";
import { shrinkImage } from "@/lib/shrink-image";

/** Uploads one or several pictures into the site's library, then shows the refreshed list. */
export function PictureUploader({ uploadTo, onUploaded }: { uploadTo: string; onUploaded?: (p: { url: string; name: string }) => void }) {
  const tr = useTr();
  const router = useRouter();
  const [busy, setBusy] = useState(0);
  const [error, setError] = useState("");
  async function upload(files: FileList) {
    setError("");
    setBusy(files.length);
    for (const file of Array.from(files)) {
      try {
        const body = new FormData();
        body.set("file", await shrinkImage(file));
        const res = await fetch(uploadTo, { method: "POST", body });
        const data = (await res.json()) as { url?: string; error?: string };
        if (!res.ok || !data.url) throw new Error(data.error ?? tr("common.upload_failed"));
        onUploaded?.({ url: data.url, name: file.name });
      } catch (e) {
        setError(`${file.name}: ${e instanceof Error ? e.message : tr("common.upload_failed")}`);
      }
      setBusy((n) => n - 1);
    }
    router.refresh();
  }
  return (
    <div className="grid gap-2 justify-items-start">
      <label className="btn">
        {busy > 0 ? tr("editor.uploading_to_go", [busy]) : tr("editor.upload_a_picture")}
        <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden disabled={busy > 0} onChange={(e) => e.target.files?.length && upload(e.target.files)} />
      </label>
      {error && <div className="text-sm" role="alert" style={{ color: "#8f2020" }}>{error}</div>}
    </div>
  );
}
