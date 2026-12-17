import { fireEvent, render, screen, within } from "@testing-library/react-native";
import { router } from "expo-router";
import { useState } from "react";

import { BackToRules, RulesTab } from "@/components/rules-tab";
import { getMyFitting } from "@/lib/fitting";
import { acceptRule, addRule, deleteRule, editRule, getRules, getRulesPublic, setRulesPublic, type RuleGroup, type StyleRule } from "@/lib/rules";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/rules", () => ({
  ...jest.requireActual("@/lib/rules"),
  getRules: jest.fn(),
  suggestRules: jest.fn(),
  acceptRule: jest.fn(),
  editRule: jest.fn(),
  deleteRule: jest.fn(),
  addRule: jest.fn(),
  getRulesPublic: jest.fn(),
  setRulesPublic: jest.fn(),
}));
jest.mock("@/lib/fitting", () => ({ ...jest.requireActual("@/lib/fitting"), getMyFitting: jest.fn() }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
let mockStyleTags = ["Tonal", "Soft", "Relaxed"];
jest.mock("@/lib/session", () => ({ useSession: () => ({ profile: { style_tags: mockStyleTags } }) }));

// The Wardrobe holds which group is open and shows Back to rules before its tabs; this stands in for it.
function Rules() {
  const [open, setOpen] = useState<RuleGroup | null>(null);
  return (
    <>
      {open ? <BackToRules onPress={() => setOpen(null)} /> : null}
      <RulesTab userId="u1" photos={[]} open={open} onOpen={setOpen} />
    </>
  );
}

async function openGroup(name: string) {
  await fireEvent.press(await screen.findByRole("button", { name: new RegExp(`^${name}`) }));
}

async function backToRules() {
  await fireEvent.press(screen.getByRole("button", { name: "Back to rules" }));
}

const cobalt: StyleRule = { id: "r1", group: "Colours", body: "Cobalt", swatch: "#2340D9", suggested: true };
const acrylic: StyleRule = { id: "r2", group: "Nevers", body: "Never buy acrylic knits", swatch: null, suggested: false };
const done = { ok: true as const, value: null };

beforeEach(() => {
  jest.clearAllMocks();
  mockStyleTags = ["Tonal", "Soft", "Relaxed"];
  jest.mocked(getRules).mockResolvedValue({ ok: true, value: [cobalt, acrylic] });
  jest.mocked(getRulesPublic).mockResolvedValue({ ok: true, value: false });
  jest.mocked(getMyFitting).mockResolvedValue({ ok: true, value: null });
  for (const action of [acceptRule, editRule, deleteRule, addRule, setRulesPublic]) {
    jest.mocked(action).mockResolvedValue(done);
  }
});

test("rules open on an overview of my look and a card per group, as in the prototype", async () => {
  await render(<Rules />);

  expect(await screen.findByText("Tonal, soft, relaxed.")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Colours" })).toBeOnTheScreen();
  expect(screen.queryByText(/suggested/)).toBeNull();
  for (const group of ["Styles", "Fits", "Materials", "Patterns", "Occasions", "Nevers"]) {
    expect(screen.getByRole("button", { name: group })).toBeOnTheScreen();
  }
  expect(screen.getByText("Never buy acrylic knits")).toBeOnTheScreen();
});

test("a group opens its rules, with suggestions marked, and goes back to the overview", async () => {
  await render(<Rules />);

  await openGroup("Colours");
  expect(screen.getByRole("header", { name: "Colours" })).toBeOnTheScreen();
  expect(screen.getByText("01")).toBeOnTheScreen();
  expect(screen.queryByText(/SUGGESTED/i)).toBeNull();
  expect(screen.getByRole("button", { name: "Accept Cobalt" })).toBeOnTheScreen();

  await backToRules();
  await openGroup("Nevers");
  expect(screen.queryByRole("button", { name: "Accept Never buy acrylic knits" })).toBeNull();
});

test("I accept, edit and delete rules", async () => {
  await render(<Rules />);

  await openGroup("Colours");
  await fireEvent.press(await screen.findByRole("button", { name: "Accept Cobalt" }));
  expect(acceptRule).toHaveBeenCalledWith("r1");

  await backToRules();
  await openGroup("Nevers");
  await fireEvent.press(screen.getByRole("button", { name: "Edit Never buy acrylic knits" }));
  await fireEvent.changeText(screen.getByLabelText("Edit Never buy acrylic knits"), "Never buy acrylic");
  await fireEvent.press(screen.getByRole("button", { name: "Save" }));
  expect(editRule).toHaveBeenCalledWith("r2", "Never buy acrylic");

  await backToRules();
  await openGroup("Colours");
  await fireEvent.press(screen.getByRole("button", { name: "Delete Cobalt" }));
  expect(deleteRule).toHaveBeenCalledWith("r1");
  expect(getRules).toHaveBeenCalledTimes(4);
});

test("I add my own never in words", async () => {
  await render(<Rules />);

  await openGroup("Nevers");
  expect(await screen.findByRole("button", { name: "Add to Nevers" })).toBeDisabled();
  await fireEvent.changeText(screen.getByLabelText("Add a rule to Nevers"), "Never buy polyester");
  await fireEvent.press(screen.getByRole("button", { name: "Add to Nevers" }));
  expect(addRule).toHaveBeenCalledWith("Nevers", "Never buy polyester");
  expect(screen.getByLabelText("Add a rule to Nevers")).toHaveDisplayValue("");
});

test("only Nevers lets me write a rule in words", async () => {
  await render(<Rules />);

  for (const group of ["Colours", "Styles", "Fits", "Materials", "Patterns"]) {
    await openGroup(group);
    expect(await screen.findByRole("header", { name: group })).toBeOnTheScreen();
    expect(screen.queryByLabelText(`Add a rule to ${group}`)).toBeNull();
    await backToRules();
  }
});

test("there's no button to ask for rule suggestions: Your Fitting suggests them", async () => {
  await render(<Rules />);

  expect(await screen.findByRole("button", { name: "Colours" })).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Suggest again" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Suggest rules" })).toBeNull();
});

test("before I have a style, the overview is headed Your Fitting with Start if I haven't done Your Fitting", async () => {
  mockStyleTags = [];
  jest.mocked(getRules).mockResolvedValue({ ok: true, value: [] });
  await render(<Rules />);

  expect(await screen.findByText("Your Fitting")).toBeOnTheScreen();
  expect(screen.queryByText("Your style, in rules.")).toBeNull();
  expect(screen.queryByText(/Take Your Fitting and RALE will suggest rules/)).toBeNull();
  await fireEvent.press(screen.getByRole("link", { name: "Start" }));
  expect(router.push).toHaveBeenCalledWith("/fitting");
});

test("once I've done Your Fitting, the button says Edit", async () => {
  mockStyleTags = [];
  jest.mocked(getMyFitting).mockResolvedValue({ ok: true, value: { answers: {}, finishedAt: "2026-12-14T10:00:00Z", skippedAt: null } });
  await render(<Rules />);

  expect(await screen.findByRole("link", { name: "Edit" })).toBeOnTheScreen();
  expect(screen.queryByRole("link", { name: "Start" })).toBeNull();
});

test("accepting a rule while my rules are private asks whether to publish them", async () => {
  await render(<Rules />);

  await openGroup("Colours");
  await fireEvent.press(await screen.findByRole("button", { name: "Accept Cobalt" }));
  expect(await screen.findByRole("header", { name: "Publish your rules?" })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Publish my rules" }));
  expect(setRulesPublic).toHaveBeenCalledWith("u1", true);
  expect(screen.queryByRole("header", { name: "Publish your rules?" })).toBeNull();
});

test("keeping them private asks again next time I accept a rule", async () => {
  jest.mocked(getRules).mockResolvedValue({ ok: true, value: [cobalt, { ...cobalt, id: "r3", body: "Oat" }] });
  await render(<Rules />);

  await openGroup("Colours");
  await fireEvent.press(await screen.findByRole("button", { name: "Accept Cobalt" }));
  await fireEvent.press(await screen.findByRole("button", { name: "Keep them private" }));
  expect(setRulesPublic).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole("button", { name: "Accept Oat" }));
  expect(await screen.findByRole("header", { name: "Publish your rules?" })).toBeOnTheScreen();
});

test("once my rules are published, accepting doesn't ask", async () => {
  jest.mocked(getRulesPublic).mockResolvedValue({ ok: true, value: true });
  await render(<Rules />);

  await openGroup("Colours");
  await fireEvent.press(await screen.findByRole("button", { name: "Accept Cobalt" }));
  expect(acceptRule).toHaveBeenCalled();
  expect(screen.queryByRole("header", { name: "Publish your rules?" })).toBeNull();
});

test("my rules show as pictures: photos for what Your Fitting can picture, colours as swatches, the rest in large words", async () => {
  const zebra: StyleRule = { id: "r3", group: "Patterns", body: "Zebra print", swatch: null, suggested: false };
  const tailored: StyleRule = { id: "r4", group: "Fits", body: "Tailored but never stiff", swatch: null, suggested: false };
  jest.mocked(getRules).mockResolvedValue({ ok: true, value: [cobalt, acrylic, zebra, tailored] });
  await render(<Rules />);

  await openGroup("Patterns");
  expect(screen.getByText("Zebra print")).toBeOnTheScreen();
  expect(screen.getAllByTestId("picture-photo")).toHaveLength(1);

  await backToRules();
  await openGroup("Fits");
  expect(screen.getByText("Tailored but never stiff")).toBeOnTheScreen();
  expect(screen.queryAllByTestId("picture-photo")).toHaveLength(0);

  await backToRules();
  await openGroup("Nevers");
  expect(screen.getByLabelText("Never: Never buy acrylic knits")).toBeOnTheScreen();
});

test("the overview's cards are filled with photos, from my rules and then from what I picked in Your Fitting", async () => {
  jest.mocked(getRules).mockResolvedValue({
    ok: true,
    value: [cobalt, acrylic, { id: "r5", group: "Patterns", body: "Zebra print", swatch: null, suggested: false }],
  });
  jest.mocked(getMyFitting).mockResolvedValue({
    ok: true,
    value: { answers: { look_1: ["Like"], look_2: ["Not me"], look_3: ["Like"], fabrics: ["Linen"], occasions: ["Work"] }, finishedAt: null, skippedAt: null },
  });
  await render(<Rules />);

  expect(within(await screen.findByRole("button", { name: "Styles" })).getAllByTestId("group-photo")).toHaveLength(2);
  expect(within(screen.getByRole("button", { name: "Patterns" })).getAllByTestId("group-photo")).toHaveLength(1);
  expect(within(screen.getByRole("button", { name: "Materials" })).getAllByTestId("group-photo")).toHaveLength(1);
  expect(within(screen.getByRole("button", { name: "Fits" })).queryAllByTestId("group-photo")).toHaveLength(0);
  expect(screen.getAllByTestId("lead-photo")).toHaveLength(2);
});

test("a group's page numbers its rules, with how to wear each and pictures, as in the prototype", async () => {
  jest.mocked(getRules).mockResolvedValue({
    ok: true,
    value: [
      { id: "f1", group: "Fits", body: "Oversized on top, wide on the bottom", detail: "Size up in shirts so they fall past the hip.", swatch: null, suggested: false },
      { id: "f2", group: "Fits", body: "Relaxed through the waist", swatch: null, suggested: true },
    ],
  });
  jest.mocked(getMyFitting).mockResolvedValue({ ok: true, value: { answers: { shape_tops: ["Oversized"] }, finishedAt: null, skippedAt: null } });
  await render(<Rules />);
  await openGroup("Fits");

  expect(screen.getByText("01")).toBeOnTheScreen();
  expect(screen.getByText("02")).toBeOnTheScreen();
  expect(screen.getByText("Oversized on top, wide on the bottom")).toBeOnTheScreen();
  expect(screen.getByText("Size up in shirts so they fall past the hip.")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Accept Relaxed through the waist" })).toBeOnTheScreen();
});

test("outside Nevers, the overview's cards show pictures, not the rules' words, and the big card waits for my colours and photos", async () => {
  const label: StyleRule = { id: "m1", group: "Materials", body: "Read the fabric label before you buy", swatch: null, suggested: true };
  jest.mocked(getRules).mockResolvedValue({ ok: true, value: [acrylic, label] });
  await render(<Rules />);

  const materials = await screen.findByRole("button", { name: "Materials" });
  expect(within(materials).queryByText("Read the fabric label before you buy")).toBeNull();
  expect(within(materials).getByTestId("example-slots")).toBeOnTheScreen();
  expect(within(materials).queryByText("1 suggested")).toBeNull();
  expect(screen.getByText("Never buy acrylic knits")).toBeOnTheScreen();
  expect(screen.getByTestId("example-palette")).toBeOnTheScreen();
});
