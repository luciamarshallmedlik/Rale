import { supabase } from "@/lib/supabase";

// A few at a time, so a big haul doesn't send dozens of requests to Claude at once.
const MAX_AT_ONCE = 3;

const requested = new Set<string>();
const waiting: string[] = [];
let running = 0;

/**
 * S3: asks the server to fill in a captured piece with AI. Each piece is asked for once per app session;
 * the server ignores pieces that are already drafted or being drafted, so asking again is harmless.
 */
export function requestAiDraft(listingId: string): void {
  if (requested.has(listingId)) {
    return;
  }
  requested.add(listingId);
  waiting.push(listingId);
  startWaiting();
}

/** True while the AI hasn't finished with a draft yet. */
export function isBeingDrafted(draft: { ai_status: string | null }): boolean {
  return draft.ai_status === "pending" || draft.ai_status === "drafting";
}

function startWaiting() {
  while (running < MAX_AT_ONCE) {
    const listingId = waiting.shift();
    if (listingId === undefined) {
      return;
    }
    running += 1;
    draftWithAi(listingId).finally(() => {
      running -= 1;
      startWaiting();
    });
  }
}

async function draftWithAi(listingId: string) {
  try {
    const { error } = await supabase.functions.invoke("draft-listing", { body: { listing_id: listingId } });
    if (error) {
      throw error;
    }
  } catch (error) {
    // Left waiting on the server; the drafts screen asks again next time it opens.
    console.error("Asking for an AI draft failed", listingId, error);
    requested.delete(listingId);
  }
}
