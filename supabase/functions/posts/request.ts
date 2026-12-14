// P1 and P2: checks a post sent by the app before anything is saved. Plain TypeScript, so the app's tests cover it.
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const MUX_UPLOAD_ID = /^[A-Za-z0-9]{1,128}$/;

// The app sends "video"; the database sorts it into a short or long video once Mux knows how long it is.
const KINDS = ["images", "article", "guide", "video", "audio"];

export type Section = { heading: string; body: string; listing_ids: string[] };
export type NewPost = {
  kind: string;
  caption: string;
  title: string;
  body: string;
  style_tags: string[];
  photo_paths: string[];
  listing_ids: string[];
  sections: Section[];
  upload_id: string | null;
};

export function field(value: unknown, key: string): unknown {
  return typeof value === "object" && value !== null ? Reflect.get(value, key) : undefined;
}

export function text(value: unknown, max: number): string | null {
  if (value === undefined || value === null) {
    return "";
  }
  return typeof value === "string" && value.length <= max ? value.trim() : null;
}

function strings(value: unknown, maxItems: number, isValid: (item: string) => boolean): string[] | null {
  if (value === undefined || value === null) {
    return [];
  }
  if (!Array.isArray(value) || value.length > maxItems) {
    return null;
  }
  const items = value.filter((item): item is string => typeof item === "string" && isValid(item));
  return items.length === value.length ? items : null;
}

// Returns the post, or what's wrong with it in words for the poster.
export function readPost(body: unknown, userId: string): NewPost | string {
  const kind = field(body, "kind");
  if (typeof kind !== "string" || !KINDS.includes(kind)) {
    return "Choose what you're posting.";
  }
  const caption = text(field(body, "caption"), 2200);
  const title = text(field(body, "title"), 150);
  const postBody = text(field(body, "body"), 20000);
  const styleTags = strings(field(body, "style_tags"), 10, (tag) => tag.trim().length > 0 && tag.length <= 40);
  const photoPaths = strings(field(body, "photo_paths"), 10, (path) => path.startsWith(`${userId}/`) && /^[\w/-]+\.jpg$/.test(path));
  const listingIds = strings(field(body, "listing_ids"), 20, (id) => UUID.test(id));
  if (caption === null) return "Keep the caption to 2,200 characters.";
  if (title === null) return "Keep the title to 150 characters.";
  if (postBody === null) return "Keep the text to 20,000 characters.";
  if (styleTags === null) return "Add up to 10 style tags.";
  if (photoPaths === null) return "Add up to 10 photos.";
  if (listingIds === null) return "Link up to 20 listings.";

  const rawSections = field(body, "sections") ?? [];
  if (!Array.isArray(rawSections) || rawSections.length > 12) {
    return "A guide can have up to 12 sections.";
  }
  const sections: Section[] = [];
  for (const raw of rawSections) {
    const heading = text(field(raw, "heading"), 120);
    const sectionBody = text(field(raw, "body"), 5000);
    const sectionListings = strings(field(raw, "listing_ids"), 20, (id) => UUID.test(id));
    if (!heading) return "Give every section a heading of up to 120 characters.";
    if (sectionBody === null) return "Keep each section's text to 5,000 characters.";
    if (sectionListings === null) return "Link up to 20 listings in each section.";
    sections.push({ heading, body: sectionBody, listing_ids: sectionListings });
  }

  const uploadId = field(body, "upload_id");
  const isMedia = kind === "video" || kind === "audio";
  if (isMedia && (typeof uploadId !== "string" || !MUX_UPLOAD_ID.test(uploadId))) return `Add your ${kind} first.`;
  if (isMedia && photoPaths.length > 0) return "Video and audio posts can't have photos too.";
  if (kind === "images" && photoPaths.length === 0) return "Add at least one photo.";
  if (kind === "article" && (!title || !postBody)) return "An article needs a title and some text.";
  if (kind === "guide" && (!title || sections.length === 0)) return "A guide needs a title and at least one section.";
  return {
    kind: kind === "video" ? "long_video" : kind,
    caption,
    title,
    body: postBody,
    style_tags: styleTags,
    photo_paths: photoPaths,
    listing_ids: listingIds,
    sections,
    upload_id: isMedia && typeof uploadId === "string" ? uploadId : null,
  };
}

