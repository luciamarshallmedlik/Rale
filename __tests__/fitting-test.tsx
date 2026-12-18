import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import Fitting from "@/app/fitting";
import { getRulesPublic, setRulesPublic, suggestRules } from "@/lib/rules";
import { getWardrobePieces, type WardrobePiece, wardrobePalette } from "@/lib/wardrobe";
import { addOwnWord, getMyFitting, NONE, NOT_SURE, PALETTES, type Question, saveFitting, skipFitting, STEPS, summarise, toggle } from "@/lib/fitting";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/session", () => ({ useSession: () => ({ session: { user: { id: "u1" } } }) }));
jest.mock("@/lib/fitting", () => ({
  ...jest.requireActual("@/lib/fitting"),
  getMyFitting: jest.fn(),
  saveFitting: jest.fn(),
  skipFitting: jest.fn(),
}));
jest.mock("expo-router", () => ({ router: { back: jest.fn(), push: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) } }));
jest.mock("@/lib/capture-permissions", () => ({ requestCapturePermissions: jest.fn() }));
jest.mock("@/lib/rules", () => ({
  ...jest.requireActual("@/lib/rules"),
  suggestRules: jest.fn(),
  getRulesPublic: jest.fn(),
  setRulesPublic: jest.fn(),
}));
jest.mock("@/lib/wardrobe", () => ({ ...jest.requireActual("@/lib/wardrobe"), getWardrobePieces: jest.fn() }));

const savedPiece = (colours: string[]): WardrobePiece => ({
  id: colours.join(),
  status: "saved",
  aiStatus: "drafted",
  category: "Knitwear",
  colours,
  fabric: "",
  pattern: null,
  brandId: null,
  brandName: null,
  isFavourite: false,
  isPublic: false,
  archived: false,
  frontPhotoUrl: null,
  photoPaths: ["u1/a_front.jpg", "u1/a_back.jpg"],
});

const many: Question = { id: "seen", options: ["Bold", "Warm", NONE, NOT_SURE] };
const one: Question = { id: "comfort", options: ["Comfort", "Aesthetic"], single: true };

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getMyFitting).mockResolvedValue({ ok: true, value: null });
  jest.mocked(saveFitting).mockResolvedValue({ ok: true, value: null });
  jest.mocked(skipFitting).mockResolvedValue({ ok: true, value: null });
  jest.mocked(getWardrobePieces).mockResolvedValue({ ok: true, value: [] });
  jest.mocked(suggestRules).mockResolvedValue({ ok: true, value: 12 });
  jest.mocked(getRulesPublic).mockResolvedValue({ ok: true, value: true });
  jest.mocked(setRulesPublic).mockResolvedValue({ ok: true, value: null });
});

test("picking: several at once, one for single questions, and opting out stands alone", () => {
  let answers = toggle({}, many, "Bold");
  answers = toggle(answers, many, "Warm");
  expect(answers.seen).toEqual(["Bold", "Warm"]);
  answers = toggle(answers, many, NOT_SURE);
  expect(answers.seen).toEqual([NOT_SURE]);
  answers = toggle(answers, many, "Bold");
  expect(answers.seen).toEqual(["Bold"]);
  answers = toggle(answers, many, "Bold");
  expect(answers.seen).toEqual([]);

  answers = toggle(toggle({}, one, "Comfort"), one, "Aesthetic");
  expect(answers.comfort).toEqual(["Aesthetic"]);
});

test("my own words are added once, trimmed, up to ten", () => {
  let answers = addOwnWord({}, "  Cosy ");
  answers = addOwnWord(answers, "cosy");
  answers = addOwnWord(answers, " ");
  expect(answers.seen_own).toEqual(["Cosy"]);
  for (let index = 0; index < 12; index++) {
    answers = addOwnWord(answers, `Word ${index}`);
  }
  expect(answers.seen_own).toHaveLength(10);
});

test("the summary leaves out opt outs and turns nevers into rules", () => {
  const summary = summarise({
    seen: ["Bold"],
    seen_own: ["Cosy"],
    palettes: ["Earth"],
    palette_own: ["#151413"],
    fabrics: [NOT_SURE],
    occasions: ["Weddings"],
    never_colours: ["Yellow"],
    never_fabrics: ["Mohair"],
  });
  expect(summary.seen).toEqual(["Bold", "Cosy"]);
  expect(summary.palettes).toEqual([["#7A4A2A", "#A9764A", "#6B6B3A", "#D9C3A0", "#3B3326"], ["#151413"]]);
  expect(summary.fabrics).toEqual([]);
  expect(summary.nevers).toEqual(["Never wear yellow", "No mohair"]);
});

test("every question lets me say None of these or Not sure yet, or is a choice of degree", () => {
  const exempt = ["comfort", "palettes", "fabric_qualities", "heels", "footwear"];
  for (const question of STEPS.flatMap((step) => step.questions)) {
    if (exempt.includes(question.id) || question.id.startsWith("look_") || question.id.startsWith("shape_")) {
      continue;
    }
    expect(question.options).toEqual(expect.arrayContaining([NONE, NOT_SURE]));
  }
});

test("no option shows a hyphen", () => {
  for (const option of STEPS.flatMap((step) => step.questions.flatMap((question) => question.options))) {
    expect(option).not.toMatch(/-/);
  }
});

test("I answer a chapter, my answers save as I go, and finishing shows my summary", async () => {
  await render(<Fitting />);
  await fireEvent.press(await screen.findByRole("button", { name: "Start" }));

  expect(screen.getByText("About you")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "I buy things but never wear them" }));
  await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
  expect(saveFitting).toHaveBeenLastCalledWith({ challenge: ["I buy things but never wear them"] }, false);

  await fireEvent.press(screen.getByRole("button", { name: "Bold" }));
  await fireEvent.changeText(screen.getByLabelText("Add your own"), "Cosy");
  await fireEvent.press(screen.getByRole("button", { name: "Add" }));
  expect(screen.getByRole("button", { name: "Cosy ×" })).toBeOnTheScreen();

  for (let step = 2; step < STEPS.length; step++) {
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
  }
  await fireEvent.press(screen.getByRole("button", { name: "Finish" }));

  expect(saveFitting).toHaveBeenLastCalledWith(expect.objectContaining({ seen: ["Bold"], seen_own: ["Cosy"] }), true);
  expect(await screen.findByRole("header", { name: "You're all fitted" })).toBeOnTheScreen();
  expect(screen.getByText("Cosy")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "See my wardrobe" }));
  expect(router.replace).toHaveBeenCalledWith("/wardrobe");

  expect(suggestRules).toHaveBeenCalledTimes(1);
  await fireEvent.press(await screen.findByRole("button", { name: "See my rules" }));
  expect(router.replace).toHaveBeenCalledWith("/wardrobe?tab=Rules");
});

test("coming back shows my earlier answers", async () => {
  jest.mocked(getMyFitting).mockResolvedValue({ ok: true, value: { answers: { challenge: [NOT_SURE] }, finishedAt: null, skippedAt: null } });
  await render(<Fitting />);
  await fireEvent.press(await screen.findByRole("button", { name: "Start" }));

  expect(screen.getByRole("button", { name: NOT_SURE })).toBeSelected();
});

test("a looks answer asks why", async () => {
  await render(<Fitting />);
  await fireEvent.press(await screen.findByRole("button", { name: "Start" }));
  for (let step = 1; step < 4; step++) {
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
  }

  expect(screen.getByText("Which of these feel like you?")).toBeOnTheScreen();
  expect(screen.queryByText("Why?")).toBeNull();
  await fireEvent.press(screen.getAllByRole("button", { name: "Like" })[0]);
  expect(screen.getByText("Why?")).toBeOnTheScreen();
});

test("a failed save keeps me on the question and says why", async () => {
  jest.mocked(saveFitting).mockResolvedValue({ ok: false, message: "We couldn't save your answers. Try again." });
  await render(<Fitting />);
  await fireEvent.press(await screen.findByRole("button", { name: "Start" }));
  await fireEvent.press(screen.getByRole("button", { name: "Continue" }));

  expect(await screen.findByText("We couldn't save your answers. Try again.")).toBeOnTheScreen();
  expect(screen.getByText("What's your biggest style challenge?")).toBeOnTheScreen();
});

test("there's no Skip for now on Your Fitting; Back takes me where I came from without skipping it", async () => {
  await render(<Fitting />);
  await fireEvent.press(await screen.findByRole("button", { name: "Back" }));

  expect(screen.queryByRole("button", { name: "Skip for now" })).toBeNull();
  expect(router.back).toHaveBeenCalled();
  expect(skipFitting).not.toHaveBeenCalled();
});

test("the style challenges are full width rows, with None of these and Not sure yet set apart", async () => {
  await render(<Fitting />);
  await fireEvent.press(await screen.findByRole("button", { name: "Start" }));

  await fireEvent.press(screen.getByRole("button", { name: "I struggle to put outfits together" }));
  expect(screen.getByRole("button", { name: "I struggle to put outfits together", selected: true })).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: NONE })).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: NOT_SURE })).toBeOnTheScreen();
});

test("how I want to be seen says it's private, and my own word is added with the Add button", async () => {
  jest.mocked(getMyFitting).mockResolvedValue({ ok: true, value: { answers: { challenge: [NOT_SURE] }, finishedAt: null, skippedAt: null } });
  await render(<Fitting />);
  await fireEvent.press(await screen.findByRole("button", { name: "Start" }));
  await fireEvent.press(screen.getByRole("button", { name: "Continue" }));

  expect(await screen.findByText("Only you can see this.")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Add", disabled: true })).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByLabelText("Add your own"), "Magnetic");
  await fireEvent.press(screen.getByRole("button", { name: "Add" }));
  expect(screen.getByRole("button", { name: "Magnetic ×", selected: true })).toBeOnTheScreen();
});

test("the colours I own most become a palette, leaving out drafts", () => {
  const draft = { ...savedPiece(["Red"]), status: "draft" as const };
  expect(wardrobePalette([savedPiece(["Blue", "Cream"]), savedPiece(["Blue"]), draft])).toEqual(["#2340D9", "#F2EBDD"]);
  expect(wardrobePalette([])).toEqual([]);
});

test("Your Fitting invites me to film my wardrobe, and I can carry on without it", async () => {
  const filmStep = STEPS.findIndex((step) => step.kind === "film") + 1;
  await render(<Fitting />);
  await fireEvent.press(await screen.findByRole("button", { name: "Start" }));
  for (let step = 1; step < filmStep; step++) {
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
  }

  expect(screen.getByRole("header", { name: "Film your wardrobe" })).toBeOnTheScreen();
  expect(screen.getByText(/optional but recommended, and you can do it later/)).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
  expect(screen.getByRole("header", { name: "Pick the palettes you love" })).toBeOnTheScreen();
});

test("once I've filmed my wardrobe, I can pick its colours as a palette", async () => {
  jest.mocked(getWardrobePieces).mockResolvedValue({ ok: true, value: [savedPiece(["Black", "Cream"])] });
  const paletteStep = STEPS.findIndex((step) => step.kind === "palettes") + 1;
  await render(<Fitting />);
  await fireEvent.press(await screen.findByRole("button", { name: "Start" }));
  for (let step = 1; step < paletteStep; step++) {
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
  }

  await fireEvent.press(await screen.findByRole("button", { name: "From your wardrobe" }));
  expect(screen.getByRole("button", { name: "From your wardrobe" })).toBeSelected();
  await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
  expect(saveFitting).toHaveBeenLastCalledWith(expect.objectContaining({ palette_wardrobe: ["#151413", "#F2EBDD"] }), false);
  expect(summarise({ palettes: [], palette_wardrobe: ["#151413"] }).palettes).toEqual([["#151413"]]);
});

test("if suggesting rules fails at the end, I see why and can try again", async () => {
  jest.mocked(getMyFitting).mockResolvedValue({ ok: true, value: { answers: {}, finishedAt: null, skippedAt: null } });
  jest.mocked(suggestRules).mockResolvedValueOnce({ ok: false, message: "We couldn't suggest rules. Try again." });
  await render(<Fitting />);
  await fireEvent.press(await screen.findByRole("button", { name: "Start" }));
  for (let step = 1; step < STEPS.length; step++) {
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
  }
  await fireEvent.press(screen.getByRole("button", { name: "Finish" }));

  expect(await screen.findByText("We couldn't suggest rules. Try again.")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByRole("button", { name: "See my rules" })).toBeOnTheScreen();
  expect(suggestRules).toHaveBeenCalledTimes(2);
});

test("at the end of Your Fitting I'm asked whether to publish my rules", async () => {
  jest.mocked(getRulesPublic).mockResolvedValue({ ok: true, value: false });
  jest.mocked(getMyFitting).mockResolvedValue({ ok: true, value: { answers: {}, finishedAt: null, skippedAt: null } });
  await render(<Fitting />);
  await fireEvent.press(await screen.findByRole("button", { name: "Start" }));
  for (let step = 1; step < STEPS.length; step++) {
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
  }
  await fireEvent.press(screen.getByRole("button", { name: "Finish" }));

  expect(await screen.findByRole("header", { name: "Publish your rules?" })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Publish my rules" }));
  expect(setRulesPublic).toHaveBeenCalledWith("u1", true);
});

test("fabrics, what I dress for and my nevers are picked from pictures, with Not sure and opt outs as words", () => {
  const visual = ["fabrics", "occasions", "never_colours", "never_fabrics", "never_necklines", "never_show", "never_lengths", "heels", "footwear", "never_wear"];
  for (const question of STEPS.flatMap((step) => step.questions)) {
    if (!visual.includes(question.id)) {
      continue;
    }
    const pictured = question.options.filter((option) => ![NONE, NOT_SURE, "Not sure"].includes(option));
    expect(question.images).toHaveLength(pictured.length);
    expect(question.options.slice(0, pictured.length)).toEqual(pictured);
  }
});

test("shapes are words, grouped by kind of piece, with Not sure as a way out", async () => {
  await goToStep("What shapes do you reach for?");

  expect(STEPS.flatMap((step) => step.questions).filter((question) => question.id.startsWith("shape_") && question.images)).toEqual([]);
  expect(screen.getByText("Tops")).toBeOnTheScreen();
  await fireEvent.press(screen.getAllByRole("button", { name: "Oversized" })[0]);
  expect(screen.getAllByRole("button", { name: "Oversized", selected: true })).toHaveLength(1);
});

test("comfort or aesthetic is one choice along a scale", async () => {
  await goToStep("Which matters more to you?");

  await fireEvent.press(screen.getByRole("button", { name: "Mostly comfort" }));
  await fireEvent.press(screen.getByRole("button", { name: "Both equally" }));
  expect(screen.getByRole("button", { name: "Both equally", selected: true })).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Mostly comfort", selected: false })).toBeOnTheScreen();
});

test("I like or rule out each look, then say why", async () => {
  await goToStep("Which of these feel like you?");

  await fireEvent.press(screen.getAllByRole("button", { name: "Like" })[0]);
  expect(screen.getAllByRole("button", { name: "Like", selected: true })).toHaveLength(1);
  expect(screen.getByText("Why?")).toBeOnTheScreen();
});

test("there are a dozen or more palettes to choose from, each different", () => {
  expect(PALETTES.length).toBeGreaterThanOrEqual(12);
  expect(new Set(PALETTES.map((palette) => palette.colours.join())).size).toBe(PALETTES.length);
});

test("what I dress for has no note under it", async () => {
  await goToStep("What do you need to dress for?");

  expect(screen.queryByText(/Pick the moments/)).toBeNull();
});

async function goToStep(title: string) {
  await render(<Fitting />);
  await fireEvent.press(await screen.findByRole("button", { name: "Start" }));
  while (!screen.queryByText(title)) {
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
  }
}

test("fabrics show a picture and a few words for each, and I pick by tapping the picture", async () => {
  await goToStep("Which fabrics do you prefer?");

  expect(screen.getByText("Breezy · crisp")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Linen" }));
  expect(screen.getByRole("button", { name: "Linen" })).toBeSelected();
  expect(screen.getByRole("button", { name: NOT_SURE })).toBeOnTheScreen();
});

test("a shape whose photo hasn't arrived yet is a plain tile with its name below, and can still be picked", async () => {
  await goToStep("What shapes do you reach for?");

  await fireEvent.press(screen.getAllByRole("button", { name: "Wide leg" })[0]);
  expect(screen.getAllByRole("button", { name: "Wide leg" })[0]).toBeSelected();
});

test("a photo shows as a photo even where the app bundles photos as objects, as on the web", async () => {
  const fitting = jest.requireActual<typeof import("@/lib/fitting")>("@/lib/fitting");
  const fabrics = fitting.STEPS.flatMap((step) => step.questions).find((question) => question.id === "fabrics");
  const original = fabrics?.images;
  if (fabrics) {
    fabrics.images = (original ?? []).map(() => ({ uri: "https://photos.test/linen.jpg" }));
  }
  try {
    await goToStep("Which fabrics do you prefer?");
    expect(screen.getAllByTestId("picture-photo").length).toBe(12);
  } finally {
    if (fabrics) {
      fabrics.images = original;
    }
  }
});

test("each colour I might never wear has its own swatch", () => {
  const colours = STEPS.flatMap((step) => step.questions).find((question) => question.id === "never_colours");
  const swatches = (colours?.images ?? []).map((picture) => (picture !== null && typeof picture === "object" && "colour" in picture ? picture.colour : null));
  const white = colours?.options.indexOf("White") ?? -1;
  expect(swatches.filter((colour, index) => colour === "#FFFFFF" && index !== white)).toEqual([]);
  expect(new Set(swatches).size).toBe(swatches.length);
});

test("if my answers give RALE nothing to suggest at the end, I'm told so rather than told my rules are ready", async () => {
  jest.mocked(suggestRules).mockResolvedValueOnce({ ok: true, value: 0 });
  await render(<Fitting />);
  await fireEvent.press(await screen.findByRole("button", { name: "Start" }));
  for (let step = 1; step < STEPS.length; step++) {
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
  }
  await fireEvent.press(screen.getByRole("button", { name: "Finish" }));

  expect(await screen.findByText("We couldn’t suggest any rules from your answers yet. Answer a few more questions in Your Fitting and try again.")).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "See my rules" })).toBeNull();
});
