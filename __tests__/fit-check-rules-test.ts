import { describeRequest, FIT_GROUPS, toChecks } from "../supabase/functions/fit-check/fit";

const listing = { title: "Linen shirt", category: "Shirts and blouses", colours: ["White", "Pink"], fabric: "Linen", size: "12", description: null, brand: null };

test("Claude's answer becomes one check per group, in order, with no dashes and unknown groups dropped", () => {
  const checks = toChecks({
    checks: [
      { group: "Materials", verdict: "yes", why: "Linen is a natural fibre - like your wool." },
      { group: "Vibes", verdict: "yes", why: "Cosy" },
      { group: "Colours", verdict: "no", why: "Pink is outside your neutrals." },
      { group: "Fits", verdict: "perfect", why: "Relaxed" },
    ],
  });
  expect(checks?.map((check) => check.group)).toEqual([...FIT_GROUPS]);
  expect(checks?.[0]).toEqual({ group: "Colours", verdict: "no", why: "Pink is outside your neutrals." });
  expect(checks?.find((check) => check.group === "Materials")?.why).toBe("Linen is a natural fibre like your wool.");
  expect(checks?.find((check) => check.group === "Fits")?.verdict).toBe("maybe");
});

test("an answer in the wrong shape is refused", () => {
  expect(toChecks(null)).toBeNull();
  expect(toChecks({ verdicts: [] })).toBeNull();
});

test("the request names my rules, the listing and the occasion, or says it's for every day", () => {
  const rules = [{ category: "Colours", body: "Neutrals and cream" }];
  expect(describeRequest(rules, listing, "Wedding guest")).toContain("<occasion>Wedding guest</occasion>");
  const everyday = describeRequest(rules, listing, null);
  expect(everyday).toContain("Colours: Neutrals and cream");
  expect(everyday).toContain("Colours: White, Pink");
  expect(everyday).toContain("everyday wardrobe");
  expect(everyday).not.toContain("Description");
});
