// P7: the For you formula. Plain functions with no database calls, so behaviour tests cover them.
export type Candidate = {
  kind: "post" | "listing";
  id: string;
  tags: string[];
  publishedAt: string;
  likesThisWeek: number;
  followed: boolean;
};

export type TasteSignal = { tag: string; signal: string; n: number };

export type FeedWeights = {
  taste: number;
  following: number;
  popularity: number;
  recency: number;
  skip: number;
  recencyHalfLifeHours: number;
};

export type Taste = { liked: Map<string, number>; skipped: Map<string, number> };

// How much each kind of signal says about what I like.
const SIGNAL_STRENGTH: Record<string, number> = { liked: 1, saved: 2, bought: 3 };
const HOUR = 60 * 60 * 1000;

export function tasteFrom(signals: TasteSignal[]): Taste {
  const liked = new Map<string, number>();
  const skipped = new Map<string, number>();
  for (const { tag, signal, n } of signals) {
    if (signal === "skipped") {
      skipped.set(tag, (skipped.get(tag) ?? 0) + n);
    } else {
      liked.set(tag, (liked.get(tag) ?? 0) + n * (SIGNAL_STRENGTH[signal] ?? 0));
    }
  }
  return { liked, skipped };
}

/** Matches with what I like, people I follow, popularity this week and how new it is, less tags I skip quickly. */
export function forYouScore(candidate: Candidate, taste: Taste, weights: FeedWeights, now: Date): number {
  const tags = new Set(candidate.tags.map((tag) => tag.toLowerCase()));
  let liked = 0;
  let skipped = 0;
  for (const tag of tags) {
    liked += taste.liked.get(tag) ?? 0;
    skipped += taste.skipped.get(tag) ?? 0;
  }
  const ageHours = Math.max(0, (now.getTime() - new Date(candidate.publishedAt).getTime()) / HOUR);
  return (
    weights.taste * Math.log2(1 + liked) +
    weights.following * (candidate.followed ? 1 : 0) +
    weights.popularity * Math.log2(1 + candidate.likesThisWeek) +
    weights.recency * 0.5 ** (ageHours / weights.recencyHalfLifeHours) -
    weights.skip * Math.log2(1 + skipped)
  );
}

/** Highest score first; ties go to the newer one. */
export function rankForYou(candidates: Candidate[], taste: Taste, weights: FeedWeights, now: Date): Candidate[] {
  const scored = candidates.map((candidate) => ({ candidate, score: forYouScore(candidate, taste, weights, now) }));
  scored.sort((a, b) => b.score - a.score || b.candidate.publishedAt.localeCompare(a.candidate.publishedAt));
  return scored.map(({ candidate }) => candidate);
}
