import { type Candidate, type FeedWeights, rankForYou, tasteFrom } from "@/lib/for-you";

const NOW = new Date("2026-12-13T12:00:00Z");
const WEIGHTS: FeedWeights = { taste: 1, following: 3, popularity: 1, recency: 4, skip: 1, recencyHalfLifeHours: 72 };
const NO_TASTE = tasteFrom([]);

function piece(id: string, tags: string[], changes: Partial<Candidate> = {}): Candidate {
  return { kind: "listing", id, tags, publishedAt: "2026-12-13T09:00:00Z", likesThisWeek: 0, followed: false, ...changes };
}

const ids = (ranked: Candidate[]) => ranked.map((item) => item.id);

test("a user who saved two linen pieces sees more linen", () => {
  const candidates = [piece("polyester top", ["polyester", "tops"]), piece("linen shirt", ["linen", "tops"]), piece("wool coat", ["wool"])];
  const taste = tasteFrom([{ tag: "linen", signal: "saved", n: 2 }]);

  expect(ids(rankForYou(candidates, taste, WEIGHTS, NOW))[0]).toBe("linen shirt");
});

test("buying says more than liking", () => {
  const candidates = [piece("ganni dress", ["ganni"]), piece("cos dress", ["cos"])];
  const taste = tasteFrom([
    { tag: "ganni", signal: "liked", n: 1 },
    { tag: "cos", signal: "bought", n: 1 },
  ]);

  expect(ids(rankForYou(candidates, taste, WEIGHTS, NOW))).toEqual(["cos dress", "ganni dress"]);
});

test("people I follow come first when nothing else differs", () => {
  const candidates = [piece("stranger", []), piece("friend", [], { followed: true })];

  expect(ids(rankForYou(candidates, NO_TASTE, WEIGHTS, NOW))).toEqual(["friend", "stranger"]);
});

test("newer and more popular things rank higher", () => {
  const old = piece("last month", [], { publishedAt: "2026-11-13T12:00:00Z" });
  const quiet = piece("quiet", []);
  const popular = piece("popular", [], { likesThisWeek: 40 });

  expect(ids(rankForYou([old, quiet, popular], NO_TASTE, WEIGHTS, NOW))).toEqual(["popular", "quiet", "last month"]);
});

test("tags I skip quickly count less for me", () => {
  const candidates = [piece("sequins", ["sequins"]), piece("plain", ["cotton"], { publishedAt: "2026-12-13T08:00:00Z" })];
  const taste = tasteFrom([{ tag: "sequins", signal: "skipped", n: 3 }]);

  expect(ids(rankForYou(candidates, NO_TASTE, WEIGHTS, NOW))[0]).toBe("sequins");
  expect(ids(rankForYou(candidates, taste, WEIGHTS, NOW))[0]).toBe("plain");
});

test("an Admin's weights change the order", () => {
  const candidates = [piece("friend", [], { followed: true }), piece("popular", [], { likesThisWeek: 40 })];

  expect(ids(rankForYou(candidates, NO_TASTE, WEIGHTS, NOW))[0]).toBe("popular");
  expect(ids(rankForYou(candidates, NO_TASTE, { ...WEIGHTS, following: 10 }, NOW))[0]).toBe("friend");
});
