import { describeOccasion, MAX_TERMS, toPlanRequest, toTerms } from "../supabase/functions/plan-occasion/plan";

const OCCASION_ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";

test("Claude's search terms are cleaned: lower case letters and spaces, once each, at most ten", () => {
  const terms = toTerms({ terms: ["Padded Shorts", "padded shorts", "wind-proof jacket", "", "   ", 42, "a".repeat(41)] });
  expect(terms).toEqual(["padded shorts", "wind proof jacket"]);
  expect(toTerms({ terms: Array.from({ length: 15 }, (_, i) => `term ${"x".repeat(i + 1)}`) })).toHaveLength(MAX_TERMS);
});

test("an answer with no usable terms is rejected", () => {
  expect(toTerms({ terms: ["!!!"] })).toBeNull();
  expect(toTerms({ rules: [] })).toBeNull();
  expect(toTerms(null)).toBeNull();
});

test("the app must send an occasion id and a brief of up to 200 characters, which may be empty", () => {
  expect(toPlanRequest({ occasionId: OCCASION_ID, brief: "  something pink  " })).toEqual({ occasionId: OCCASION_ID, brief: "something pink" });
  expect(toPlanRequest({ occasionId: OCCASION_ID, brief: "   " })).toEqual({ occasionId: OCCASION_ID, brief: "" });
  expect(toPlanRequest({ occasionId: OCCASION_ID, brief: "x".repeat(201) })).toBeNull();
  expect(toPlanRequest({ occasionId: "not an id", brief: "shorts" })).toBeNull();
  expect(toPlanRequest("shorts")).toBeNull();
});

test("Claude gets the occasion and what they're looking for, kept apart from its instructions", () => {
  expect(describeOccasion("Hen do", "something pink")).toBe("<occasion>Hen do</occasion>\n<looking_for>something pink</looking_for>");
  expect(describeOccasion("Cycling weekend", "")).toBe("<occasion>Cycling weekend</occasion>");
});
