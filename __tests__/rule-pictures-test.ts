import { STEPS } from "@/lib/fitting";
import { rulePicture } from "@/lib/rule-pictures";
import type { StyleRule } from "@/lib/rules";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));

const rule = (group: StyleRule["group"], body: string, swatch: string | null = null): StyleRule => ({ id: body, group, body, swatch, suggested: false });
const photoOf = (questionId: string, option: string) => {
  const question = STEPS.flatMap((step) => step.questions).find((item) => item.id === questionId);
  return question?.images?.[question.options.indexOf(option)];
};

test("a colour rule shows its colour", () => {
  expect(rulePicture(rule("Colours", "Navy", "#1F2A44"))).toEqual({ colour: "#1F2A44" });
});

test("a rule naming a pattern or fabric shows its Fitting photo, plurals included", () => {
  expect(rulePicture(rule("Patterns", "Zebra print"))).toBe(photoOf("patterns", "Zebra"));
  expect(rulePicture(rule("Patterns", "Classic checks"))).toBe(photoOf("patterns", "Check"));
  expect(rulePicture(rule("Materials", "Wool in winter"))).toBe(photoOf("fabrics", "Wool"));
});

test("the most specific name wins", () => {
  expect(rulePicture(rule("Patterns", "Clashing stripes"))).toBe(photoOf("patterns", "Clashing stripes"));
});

test("a rule with nothing to picture shows its words", () => {
  expect(rulePicture(rule("Fits", "Tailored but never stiff"))).toBeNull();
  expect(rulePicture(rule("Styles", "Spotless white trainers"))).toBeNull();
});
