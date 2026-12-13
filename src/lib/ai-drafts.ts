import { supabase } from "@/lib/supabase";

// A few at a time, so a big haul doesn't send dozens of requests to Claude at once.
const MAX_AT_ONCE = 3;

/** A draft listing (S3) or a draft wardrobe piece (W2). */
type Request = { id: string; kind: "listing" | "wardrobe" };

const requested = new Set<string>();
const waiting: Request[] = [];
let running = 0;

/**
 * S3: asks the server to fill in a captured piece with AI. Each piece is asked for once per app session;
 * the server ignores pieces that are already drafted or being drafted, so asking again is harmless.
 */
export function requestAiDraft(listingId: string): void {
  request({ id: listingId, kind: "listing" });
}

/** W2: the same for a filmed wardrobe piece. */
export function requestWardrobeDraft(pieceId: string): void {
  request({ id: pieceId, kind: "wardrobe" });
}

function request(next: Request) {
  if (requested.has(next.id)) {
    return;
  }
  requested.add(next.id);
  waiting.push(next);
  startWaiting();
}

/** True while the AI hasn't finished with a draft yet. */
export function isBeingDrafted(draft: { ai_status: string | null }): boolean {
  return draft.ai_status === "pending" || draft.ai_status === "drafting";
}

function startWaiting() {
  while (running < MAX_AT_ONCE) {
    const next = waiting.shift();
    if (next === undefined) {
      return;
    }
    running += 1;
    draftWithAi(next).finally(() => {
      running -= 1;
      startWaiting();
    });
  }
}

async function draftWithAi({ id, kind }: Request) {
  try {
    const body = kind === "wardrobe" ? { wardrobe_piece_id: id } : { listing_id: id };
    const { error } = await supabase.functions.invoke("draft-listing", { body });
    if (error) {
      throw error;
    }
  } catch (error) {
    // Left waiting on the server; the drafts screen asks again next time it opens.
    console.error("Asking for an AI draft failed", id, error);
    requested.delete(id);
  }
}
