// P7: For you deals posts out across kinds (images, shorts, audio and so on), so the feed stays varied. Kinds I like
// or save get a slightly bigger share and kinds I skip quickly a smaller one, but every kind keeps a place.
export type KindSignal = { kind: string; signal: string; n: number };

const SIGNAL_STRENGTH: Record<string, number> = { liked: 1, saved: 2, skipped: -1 };
// How strongly engagement tilts the mix: a kind I've liked and saved a dozen times gets about three times the share.
const TILT = 0.5;
const SMALLEST_SHARE = 0.4;

export type KindShares = Map<string, number>;

export function kindShares(signals: KindSignal[]): KindShares {
  const scores = new Map<string, number>();
  for (const { kind, signal, n } of signals) {
    scores.set(kind, (scores.get(kind) ?? 0) + n * (SIGNAL_STRENGTH[signal] ?? 0));
  }
  const shares: KindShares = new Map();
  for (const [kind, score] of scores) {
    const tilt = 1 + TILT * Math.log2(1 + Math.abs(score));
    shares.set(kind, Math.max(SMALLEST_SHARE, score >= 0 ? tilt : 1 / tilt));
  }
  return shares;
}

/** Keeps each kind in ranked order, and at each place picks the kind furthest behind its share; ties go to the better ranked. */
export function mixKinds<T extends { kind: string }>(ranked: T[], shares: KindShares): T[] {
  const queues = new Map<string, { rank: number; item: T }[]>();
  ranked.forEach((item, rank) => queues.set(item.kind, [...(queues.get(item.kind) ?? []), { rank, item }]));
  const taken = new Map<string, number>();
  const mixed: T[] = [];
  while (mixed.length < ranked.length) {
    let best: { kind: string; need: number; rank: number } | null = null;
    for (const [kind, queue] of queues) {
      const next = queue[0];
      if (!next) {
        continue;
      }
      const need = ((taken.get(kind) ?? 0) + 1) / (shares.get(kind) ?? 1);
      if (!best || need < best.need || (need === best.need && next.rank < best.rank)) {
        best = { kind, need, rank: next.rank };
      }
    }
    if (!best) {
      break;
    }
    const next = queues.get(best.kind)?.shift();
    if (next) {
      mixed.push(next.item);
    }
    taken.set(best.kind, (taken.get(best.kind) ?? 0) + 1);
  }
  return mixed;
}
