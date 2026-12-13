import { failure } from "@/lib/drafts";
import type { FeedItem } from "@/lib/feed";
import type { ListingSummary, Result } from "@/lib/listings";
import { uploadJpeg } from "@/lib/photo-upload";
import { POST_SUMMARY_COLUMNS, type PostSummary } from "@/lib/posts";
import { supabase } from "@/lib/supabase";

export type Campaign = {
  id: string;
  title: string;
  image_path: string;
  starts_at: string;
  ends_at: string;
  items: FeedItem[];
};

export type CampaignInput = {
  title: string;
  imagePath: string;
  startsAt: string;
  endsAt: string;
  listingIds: string[];
  postIds: string[];
};

const BUCKET = "campaign-images";
const IMAGE_WIDTH = 1600;
const LOAD_ERROR = "We couldn't load this. Check your connection and try again.";
const COLUMNS = `id, title, image_path, starts_at, ends_at, campaign_items (position, listing:listings (id, title, price_pence, size, delivery_speeds, front_photo_path, status), post:posts (${POST_SUMMARY_COLUMNS}))`;

type CampaignRow = Omit<Campaign, "items"> & {
  campaign_items: { position: number; listing: ListingSummary | null; post: PostSummary | null }[];
};

/** P8: the campaign pinned to the top of Home and Inspiration: the newest one running now. */
export async function getRunningCampaign(): Promise<Result<Campaign | null>> {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("campaigns")
    .select(COLUMNS)
    .lte("starts_at", now)
    .gt("ends_at", now)
    .order("starts_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    console.error("Loading the campaign failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data ? withItems(data) : null };
}

export async function getCampaign(id: string): Promise<Result<Campaign | null>> {
  const { data, error } = await supabase.from("campaigns").select(COLUMNS).eq("id", id).maybeSingle();
  if (error) {
    console.error("Loading the campaign failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data ? withItems(data) : null };
}

/** For Admins: every campaign, newest first, including ones not running. */
export async function getAllCampaigns(): Promise<Result<Campaign[]>> {
  const { data, error } = await supabase.from("campaigns").select(COLUMNS).order("starts_at", { ascending: false });
  if (error) {
    console.error("Loading campaigns failed", error);
    return { ok: false, message: LOAD_ERROR };
  }
  return { ok: true, value: data.map(withItems) };
}

export function campaignImageUrl(path: string): string {
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

export async function uploadCampaignImage(userId: string, imageUri: string): Promise<Result<string>> {
  return uploadJpeg(BUCKET, `${userId}/${Date.now()}.jpg`, imageUri, IMAGE_WIDTH, "campaign image");
}

export async function saveCampaign(id: string | null, campaign: CampaignInput, reason: string): Promise<Result<string>> {
  const { data, error } = await supabase.rpc("save_campaign", {
    p_id: id ?? undefined,
    p_title: campaign.title,
    p_image_path: campaign.imagePath,
    p_starts_at: campaign.startsAt,
    p_ends_at: campaign.endsAt,
    p_listing_ids: campaign.listingIds,
    p_post_ids: campaign.postIds,
    p_reason: reason,
  });
  return error ? failure("Saving campaign", error) : { ok: true, value: data };
}

export async function deleteCampaign(id: string, reason: string): Promise<Result<null>> {
  const { error } = await supabase.rpc("delete_campaign", { p_id: id, p_reason: reason });
  return error ? failure("Deleting campaign", error) : { ok: true, value: null };
}

/** The ids in post links an Admin pastes, like https://…/post/<id>. */
export function postIdsIn(text: string): string[] {
  return [...new Set(text.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi) ?? [])];
}

function withItems({ campaign_items, ...campaign }: CampaignRow): Campaign {
  return {
    ...campaign,
    items: [...campaign_items]
      .sort((a, b) => a.position - b.position)
      .flatMap((item): FeedItem[] =>
        item.listing ? [{ type: "listing", listing: item.listing }] : item.post ? [{ type: "post", post: item.post }] : [],
      ),
  };
}
