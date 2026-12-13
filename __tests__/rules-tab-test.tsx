import { fireEvent, render, screen } from "@testing-library/react-native";

import { RulesTab } from "@/components/rules-tab";
import { acceptRule, addRule, deleteRule, editRule, getRules, getRulesPublic, setRulesPublic, type StyleRule, suggestRules } from "@/lib/rules";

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
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));

const cobalt: StyleRule = { id: "r1", group: "Colours", body: "Cobalt", swatch: "#2340D9", suggested: true };
const acrylic: StyleRule = { id: "r2", group: "Nevers", body: "Never buy acrylic knits", swatch: null, suggested: false };
const done = { ok: true as const, value: null };

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getRules).mockResolvedValue({ ok: true, value: [cobalt, acrylic] });
  jest.mocked(getRulesPublic).mockResolvedValue({ ok: true, value: false });
  for (const action of [acceptRule, editRule, deleteRule, addRule, setRulesPublic]) {
    jest.mocked(action).mockResolvedValue(done);
  }
});

test("rules are grouped as in the prototype, with suggestions marked", async () => {
  await render(<RulesTab userId="u1" />);

  for (const group of ["Colours", "Styles", "Fits", "Materials", "Patterns", "Occasions", "Nevers"]) {
    expect(await screen.findByRole("header", { name: group })).toBeOnTheScreen();
  }
  expect(screen.getByText("Suggested")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Accept Cobalt" })).toBeOnTheScreen();
  expect(screen.queryByRole("button", { name: "Accept Never buy acrylic knits" })).toBeNull();
});

test("I accept, edit and delete rules", async () => {
  await render(<RulesTab userId="u1" />);

  await fireEvent.press(await screen.findByRole("button", { name: "Accept Cobalt" }));
  expect(acceptRule).toHaveBeenCalledWith("r1");

  await fireEvent.press(screen.getByRole("button", { name: "Edit Never buy acrylic knits" }));
  await fireEvent.changeText(screen.getByLabelText("Edit Never buy acrylic knits"), "Never buy acrylic");
  await fireEvent.press(screen.getByRole("button", { name: "Save" }));
  expect(editRule).toHaveBeenCalledWith("r2", "Never buy acrylic");

  await fireEvent.press(screen.getByRole("button", { name: "Delete Cobalt" }));
  expect(deleteRule).toHaveBeenCalledWith("r1");
  expect(getRules).toHaveBeenCalledTimes(4);
});

test("I add my own rule to a group", async () => {
  await render(<RulesTab userId="u1" />);

  expect(await screen.findByRole("button", { name: "Add to Fits" })).toBeDisabled();
  await fireEvent.changeText(screen.getByLabelText("Add a rule to Fits"), "Relaxed through the waist");
  await fireEvent.press(screen.getByRole("button", { name: "Add to Fits" }));
  expect(addRule).toHaveBeenCalledWith("Fits", "Relaxed through the waist");
  expect(screen.getByLabelText("Add a rule to Fits")).toHaveDisplayValue("");
});

test("I ask for new suggestions, and see why if it fails", async () => {
  jest.mocked(suggestRules).mockResolvedValue({ ok: false, message: "You can ask for new suggestions 5 times a day. Try again tomorrow." });
  await render(<RulesTab userId="u1" />);

  await fireEvent.press(await screen.findByRole("button", { name: "Suggest again" }));
  expect(suggestRules).toHaveBeenCalled();
  expect(await screen.findByText("You can ask for new suggestions 5 times a day. Try again tomorrow.")).toBeOnTheScreen();
});

test("with no rules yet, I'm pointed to the Fitting", async () => {
  jest.mocked(getRules).mockResolvedValue({ ok: true, value: [] });
  await render(<RulesTab userId="u1" />);

  expect(await screen.findByText(/Take the Fitting and RALE will suggest rules/)).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Suggest rules" })).toBeOnTheScreen();
});

test("accepting a rule while my rules are private asks whether to publish them", async () => {
  await render(<RulesTab userId="u1" />);

  await fireEvent.press(await screen.findByRole("button", { name: "Accept Cobalt" }));
  expect(await screen.findByRole("header", { name: "Publish your rules?" })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "Publish my rules" }));
  expect(setRulesPublic).toHaveBeenCalledWith("u1", true);
  expect(screen.queryByRole("header", { name: "Publish your rules?" })).toBeNull();
});

test("keeping them private asks again next time I accept a rule", async () => {
  jest.mocked(getRules).mockResolvedValue({ ok: true, value: [cobalt, { ...cobalt, id: "r3", body: "Oat" }] });
  await render(<RulesTab userId="u1" />);

  await fireEvent.press(await screen.findByRole("button", { name: "Accept Cobalt" }));
  await fireEvent.press(await screen.findByRole("button", { name: "Keep them private" }));
  expect(setRulesPublic).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole("button", { name: "Accept Oat" }));
  expect(await screen.findByRole("header", { name: "Publish your rules?" })).toBeOnTheScreen();
});

test("once my rules are published, accepting doesn't ask", async () => {
  jest.mocked(getRulesPublic).mockResolvedValue({ ok: true, value: true });
  await render(<RulesTab userId="u1" />);

  await fireEvent.press(await screen.findByRole("button", { name: "Accept Cobalt" }));
  expect(acceptRule).toHaveBeenCalled();
  expect(screen.queryByRole("header", { name: "Publish your rules?" })).toBeNull();
});
