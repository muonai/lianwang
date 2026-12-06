// File storage for uploaded images. Local disk in development, a Google Cloud
// Storage bucket in production (called from the server with the service's own identity).
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

// Room for an animated picture; phone photos are scaled down in the browser before they are sent.
export const MAX_UPLOAD_MB = 8;
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;
export const IMAGE_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

function localPath(key: string) {
  return join(process.cwd(), ".data", "uploads", key);
}

async function gcsToken(): Promise<string> {
  const res = await fetch(
    "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token",
    { headers: { "Metadata-Flavor": "Google" } },
  );
  if (!res.ok) throw new Error(`could not get storage credentials: ${res.status}`);
  return ((await res.json()) as { access_token: string }).access_token;
}

export async function putObject(key: string, body: Uint8Array, contentType: string): Promise<void> {
  if ((process.env.STORAGE_DRIVER ?? "local") === "local") {
    await mkdir(dirname(localPath(key)), { recursive: true });
    await writeFile(localPath(key), body);
    return;
  }
  const bucket = process.env.GCS_BUCKET;
  const res = await fetch(
    `https://storage.googleapis.com/upload/storage/v1/b/${bucket}/o?uploadType=media&name=${encodeURIComponent(key)}`,
    { method: "POST", headers: { Authorization: `Bearer ${await gcsToken()}`, "Content-Type": contentType }, body: Buffer.from(body) },
  );
  if (!res.ok) throw new Error(`upload failed: ${res.status}`);
}

export async function deleteObject(key: string): Promise<void> {
  if ((process.env.STORAGE_DRIVER ?? "local") === "local") {
    await rm(localPath(key), { force: true });
    return;
  }
  const res = await fetch(`https://storage.googleapis.com/storage/v1/b/${process.env.GCS_BUCKET}/o/${encodeURIComponent(key)}`, {
    method: "DELETE", headers: { Authorization: `Bearer ${await gcsToken()}` },
  });
  if (!res.ok && res.status !== 404) throw new Error(`delete failed: ${res.status}`);
}

export async function getObject(key: string): Promise<Uint8Array | null> {
  if ((process.env.STORAGE_DRIVER ?? "local") === "local") {
    try {
      return await readFile(localPath(key));
    } catch {
      return null;
    }
  }
  const bucket = process.env.GCS_BUCKET;
  const res = await fetch(
    `https://storage.googleapis.com/storage/v1/b/${bucket}/o/${encodeURIComponent(key)}?alt=media`,
    { headers: { Authorization: `Bearer ${await gcsToken()}` } },
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`download failed: ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}
