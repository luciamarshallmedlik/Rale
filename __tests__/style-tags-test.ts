import { parseStyleTags } from "@/lib/profiles";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));

test("comma-separated tags are trimmed", () => {
  expect(parseStyleTags(" Knitwear,  Print clash ")).toEqual(["Knitwear", "Print clash"]);
});

test("blank entries and repeats are dropped", () => {
  expect(parseStyleTags("Knitwear,, ,Knitwear,Denim,")).toEqual(["Knitwear", "Denim"]);
});

test("an empty box means no tags", () => {
  expect(parseStyleTags("")).toEqual([]);
});
