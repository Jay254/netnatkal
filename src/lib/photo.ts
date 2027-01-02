/** Where a staff member's photo is, or null when they have none. `version` changes with the photo, so browsers can keep it. */
export const photoUrl = (staffId: string, version: string | null | undefined) => (version ? `/api/farm/staff/${staffId}/photo?v=${version}` : null);

const SIDE = 256;

/**
 * Turns a chosen picture into a small square JPEG, as base64: the middle of the picture, 256 pixels a side.
 * Done in the browser, so a 4 MB phone photo goes up as about 30 KB and the server never handles big files.
 */
export async function squarePhoto(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("That file is not a photo. Choose a picture.");
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => {
    throw new Error("This photo can't be opened here. Choose a JPEG or PNG.");
  });
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIDE;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, SIDE, SIDE);
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIDE, SIDE);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.85).split(",")[1];
}
