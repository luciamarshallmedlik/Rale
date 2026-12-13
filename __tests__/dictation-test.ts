import { joinSpeech, mentionedDetails, missingDetailsMessage, spokenCommand, WARDROBE_DETAILS, withoutCommand } from "@/lib/dictation";

test("saying Photo, Next or Finished at the end is a command", () => {
  expect(spokenCommand("Ganni dress photo")).toBe("photo");
  expect(spokenCommand("Size 10, next")).toBe("next");
  expect(spokenCommand("Finished.")).toBe("finished");
});

test("the same words in the middle of a description aren't commands", () => {
  expect(spokenCommand("next day delivery please")).toBeNull();
  expect(spokenCommand("photo print dress")).toBeNull();
  expect(spokenCommand("Nextdoor brand")).toBeNull();
});

test("the saved description drops the command that ended it", () => {
  expect(withoutCommand("Ganni dress, size 10, excellent condition, next")).toBe("Ganni dress, size 10, excellent condition");
  expect(withoutCommand("Next")).toBe("");
});

test("pieces of speech join with single spaces", () => {
  expect(joinSpeech("", "Ganni dress")).toBe("Ganni dress");
  expect(joinSpeech("Ganni dress", " size 10 ")).toBe("Ganni dress size 10");
});

test("the detail prompts clear as the seller mentions each one", () => {
  const said = "Ganni wrap dress in green silk, size 10, excellent condition, £45";
  expect([...mentionedDetails(said, ["Ganni", "COS"])].sort()).toEqual(
    ["Brand", "Colour", "Condition", "Fabric", "Price", "Size"].sort(),
  );
  expect([...mentionedDetails("a lovely dress", ["Ganni"])]).toEqual([]);
});

test("moving on with details missing names them, and nothing when all were said", () => {
  expect(missingDetailsMessage(new Set(["Brand", "Colour", "Condition", "Fabric"]))).toBe(
    "You haven't said the size and price yet. Say them now, or say “Next” again to carry on.",
  );
  expect(missingDetailsMessage(new Set(["Brand", "Size", "Colour", "Condition", "Fabric"]))).toBe(
    "You haven't said the price yet. Say it now, or say “Next” again to carry on.",
  );
  expect(missingDetailsMessage(new Set(["Brand", "Size", "Colour", "Condition", "Fabric", "Price"]))).toBeNull();
});

test("filming my wardrobe only asks for the brand, colour and fabric", () => {
  expect(missingDetailsMessage(new Set(["Brand", "Colour", "Fabric"]), WARDROBE_DETAILS)).toBeNull();
  expect(missingDetailsMessage(new Set(["Brand"]), WARDROBE_DETAILS)).toBe(
    "You haven't said the colour and fabric yet. Say them now, or say “Next” again to carry on.",
  );
});
