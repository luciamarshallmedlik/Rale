import { describeAnswers, describeWardrobe, MAX_RULES, toRules } from "../supabase/functions/suggest-rules/rules";

test("Claude's rules are checked: known groups, no dashes, once each, swatches only for colours", () => {
  const rules = toRules({
    rules: [
      { category: "Colours", body: "Cobalt", swatch: "#2340d9" },
      { category: "Colours", body: "cobalt", swatch: "#2340D9" },
      { category: "Fits", body: "High-waisted, relaxed", swatch: "#FFFFFF" },
      { category: "Vibes", body: "Cosy", swatch: null },
      { category: "Nevers", body: "   ", swatch: null },
      { category: "Colours", body: "Oat", swatch: "oat" },
    ],
  });
  expect(rules).toEqual([
    { category: "Colours", body: "Cobalt", swatch: "#2340D9" },
    { category: "Fits", body: "High waisted, relaxed", swatch: null },
    { category: "Colours", body: "Oat", swatch: null },
  ]);
});

test("no more than the most rules, each kept short", () => {
  const many = Array.from({ length: 40 }, (_, index) => ({ category: "Styles", body: `Rule ${index} ${"x".repeat(100)}`, swatch: null }));
  const rules = toRules({ rules: many }) ?? [];
  expect(rules).toHaveLength(MAX_RULES);
  expect(rules.every((rule) => rule.body.length <= 80)).toBe(true);
  expect(toRules("nonsense")).toBeNull();
});

test("my answers and wardrobe are passed on as descriptions", () => {
  expect(describeAnswers({ never_colours: ["Yellow"], seen: [] })).toBe("<fitting_answers>\nnever colours: Yellow\n</fitting_answers>");
  expect(describeAnswers({})).toBe("They haven't answered any questions yet.");
  expect(describeWardrobe([{ category: "Knitwear", colours: ["Blue", "Cream"], fabric: "Wool", pattern: null }])).toBe(
    "<wardrobe>\nKnitwear, Blue and Cream, Wool\n</wardrobe>",
  );
  expect(describeWardrobe([])).toBe("They haven't filmed their wardrobe.");
});
