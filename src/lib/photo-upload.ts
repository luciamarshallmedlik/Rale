import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

import type { Result } from "@/lib/listings";
import { supabase } from "@/lib/supabase";

/** Resizes a photo to the given width as a JPEG and uploads it to the bucket at the path. Returns the path. */
export async function uploadJpeg(bucket: string, path: string, imageUri: string, width: number, what: string): Promise<Result<string>> {
  let body: ArrayBuffer;
  try {
    const rendered = await ImageManipulator.manipulate(imageUri).resize({ width }).renderAsync();
    const resized = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
    body = await (await fetch(resized.uri)).arrayBuffer();
  } catch (error) {
    console.error(`Preparing ${what} failed`, error);
    return { ok: false, message: "We couldn't use that photo. Try a different one." };
  }
  const { error } = await supabase.storage.from(bucket).upload(path, body, { contentType: "image/jpeg" });
  if (error) {
    console.error(`Uploading ${what} failed`, error);
    return { ok: false, message: "We couldn't upload that photo. Try again." };
  }
  return { ok: true, value: path };
}
