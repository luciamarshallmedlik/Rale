import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

import type { Database } from "@/lib/database.types";
import { supabase } from "@/lib/supabase";

type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];

export type Profile = Pick<ProfileRow, "id" | "username" | "display_name" | "bio" | "style_tags" | "avatar_path" | "seller_kind" | "is_verified_brand">;

export type ProfileChanges = Pick<Profile, "username" | "display_name" | "bio" | "style_tags">;

type Result<T> = { ok: true; value: T } | { ok: false; message: string };

const PROFILE_COLUMNS = "id, username, display_name, bio, style_tags, avatar_path, seller_kind, is_verified_brand";
const AVATAR_BUCKET = "avatars";
const AVATAR_WIDTH = 512;
const GENERIC_ERROR = "Something went wrong. Try again.";

// Database rules that reject a change, and what to tell the person.
const CONSTRAINT_MESSAGES: Record<string, string> = {
  profiles_username_key: "That username is taken.",
  profiles_username_check: "Usernames are 3 to 30 characters: letters, numbers, full stops and underscores.",
  profiles_display_name_check: "Enter a display name of up to 50 characters.",
  profiles_bio_length: "Your bio can be up to 300 characters.",
  profiles_style_tags_valid: "Add up to 3 style tags, each 2 to 24 characters.",
};

export async function getProfileById(id: string): Promise<Result<Profile | null>> {
  const { data, error } = await supabase.from("profiles").select(PROFILE_COLUMNS).eq("id", id).maybeSingle();
  if (error) {
    console.error("Loading profile by id failed", error);
    return { ok: false, message: GENERIC_ERROR };
  }
  return { ok: true, value: data };
}

export async function getProfileByUsername(username: string): Promise<Result<Profile | null>> {
  const { data, error } = await supabase
    .from("profiles")
    .select(PROFILE_COLUMNS)
    .eq("username", username.toLowerCase())
    .maybeSingle();
  if (error) {
    console.error("Loading profile by username failed", error);
    return { ok: false, message: GENERIC_ERROR };
  }
  return { ok: true, value: data };
}

export async function updateProfile(id: string, changes: ProfileChanges): Promise<Result<null>> {
  const { error } = await supabase
    .from("profiles")
    .update({
      username: changes.username.trim().toLowerCase(),
      display_name: changes.display_name.trim(),
      bio: changes.bio.trim(),
      style_tags: changes.style_tags,
    })
    .eq("id", id);
  if (error) {
    const known = Object.keys(CONSTRAINT_MESSAGES).find((name) => error.message.includes(name));
    if (known) {
      return { ok: false, message: CONSTRAINT_MESSAGES[known] };
    }
    console.error("Updating profile failed", error);
    return { ok: false, message: GENERIC_ERROR };
  }
  return { ok: true, value: null };
}

/** Resizes the photo, uploads it, points the profile at it, then removes the previous photo. */
export async function replaceAvatar(profile: Profile, imageUri: string): Promise<Result<string>> {
  let body: ArrayBuffer;
  try {
    const rendered = await ImageManipulator.manipulate(imageUri).resize({ width: AVATAR_WIDTH }).renderAsync();
    const resized = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
    body = await (await fetch(resized.uri)).arrayBuffer();
  } catch (error) {
    console.error("Preparing profile photo failed", error);
    return { ok: false, message: "We couldn't use that photo. Try a different one." };
  }

  const path = `${profile.id}/${Date.now()}.jpg`;
  const upload = await supabase.storage.from(AVATAR_BUCKET).upload(path, body, { contentType: "image/jpeg" });
  if (upload.error) {
    console.error("Uploading profile photo failed", upload.error);
    return { ok: false, message: "We couldn't upload that photo. Try again." };
  }

  const { error } = await supabase.from("profiles").update({ avatar_path: path }).eq("id", profile.id);
  if (error) {
    console.error("Saving profile photo failed", error);
    return { ok: false, message: GENERIC_ERROR };
  }

  if (profile.avatar_path) {
    const removal = await supabase.storage.from(AVATAR_BUCKET).remove([profile.avatar_path]);
    if (removal.error) {
      // The new photo is saved; the old file is only left behind in storage.
      console.error("Removing previous profile photo failed", removal.error);
    }
  }
  return { ok: true, value: path };
}

export function avatarUrl(path: string): string {
  return supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Splits "Knitwear, Print clash" into tags, dropping blanks and repeats. The database checks the limits. */
export function parseStyleTags(input: string): string[] {
  const tags = input
    .split(",")
    .map((tag) => tag.trim())
    .filter((tag) => tag.length > 0);
  return [...new Set(tags)];
}
