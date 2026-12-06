// Runs in the browser. A phone photo is several megabytes; before it is sent it
// is scaled down to a size that still looks sharp on any screen. Uploads are
// then quick on a mobile connection and stay under the size limit. Only JPEG
// photos are touched: PNG logos and QR codes are sent as they are.
export async function shrinkImage(file: File, maxSide = 2000): Promise<File> {
  if (file.type !== "image/jpeg" || file.size < 400_000) return file;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.85));
    return blob && blob.size < file.size ? new File([blob], file.name, { type: "image/jpeg" }) : file;
  } catch {
    return file; // a browser that cannot do this sends the original
  }
}
