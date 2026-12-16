import { kindShares, mixKinds } from "@/lib/feed-mix";

type Item = { id: string; kind: string };
const items = (kind: string, count: number): Item[] => Array.from({ length: count }, (_, i) => ({ id: `${kind}${i + 1}`, kind }));
const kinds = (mixed: Item[]) => mixed.map((item) => item.kind);

test("For you mixes kinds instead of showing a run of the same kind", () => {
  // Ranked with all the images first, as a new account with no likes might see it.
  const ranked = [...items("images", 4), ...items("audio", 2), ...items("short_video", 2)];

  const mixed = mixKinds(ranked, kindShares([]));

  expect(kinds(mixed).slice(0, 3).sort()).toEqual(["audio", "images", "short_video"]);
  expect(mixed).toHaveLength(ranked.length);
});

test("within each kind, the best ranked comes first", () => {
  const ranked = [...items("images", 3), ...items("audio", 3)];

  const mixed = mixKinds(ranked, kindShares([]));

  expect(mixed.filter((item) => item.kind === "images").map((item) => item.id)).toEqual(["images1", "images2", "images3"]);
});

test("a kind I engage with more gets a slightly bigger share, but the others still show", () => {
  const ranked = [...items("images", 12), ...items("audio", 12), ...items("long_video", 12)];
  const shares = kindShares([
    { kind: "audio", signal: "liked", n: 6 },
    { kind: "audio", signal: "saved", n: 3 },
  ]);

  const first12 = kinds(mixKinds(ranked, shares).slice(0, 12));
  const count = (kind: string) => first12.filter((k) => k === kind).length;

  expect(count("audio")).toBeGreaterThan(count("images"));
  expect(count("images")).toBeGreaterThanOrEqual(2);
  expect(count("long_video")).toBeGreaterThanOrEqual(2);
});

test("a kind I skip quickly gets a smaller share, but never disappears", () => {
  const ranked = [...items("images", 12), ...items("audio", 12)];
  const shares = kindShares([{ kind: "audio", signal: "skipped", n: 20 }]);

  const first12 = kinds(mixKinds(ranked, shares).slice(0, 12));

  expect(first12.filter((k) => k === "audio").length).toBeLessThan(6);
  expect(first12).toContain("audio");
});
