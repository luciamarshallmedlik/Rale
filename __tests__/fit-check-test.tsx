import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import { FitCheckPanel } from "@/components/fit-check";
import { checkFit } from "@/lib/fit-check";
import { getOccasions } from "@/lib/occasions";
import { getRules, type StyleRule } from "@/lib/rules";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/fit-check", () => ({ checkFit: jest.fn() }));
jest.mock("@/lib/occasions", () => ({ getOccasions: jest.fn() }));
jest.mock("@/lib/rules", () => ({ getRules: jest.fn() }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));

const accepted: StyleRule = { id: "r1", group: "Colours", body: "Neutrals and cream", swatch: null, suggested: false };
const checks = [
  { group: "Colours", verdict: "no" as const, why: "Pink is outside your neutrals." },
  { group: "Materials", verdict: "yes" as const, why: "Linen is a natural fibre." },
  { group: "Fits", verdict: "maybe" as const, why: "You haven't set a fit rule yet." },
];

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getRules).mockResolvedValue({ ok: true, value: [accepted] });
  jest.mocked(checkFit).mockResolvedValue({ ok: true, value: checks });
  jest.mocked(getOccasions).mockResolvedValue({ ok: true, value: [{ id: "o1", name: "Wedding guest", filters: {} as never, brief: "", looksFor: [] }] });
});

async function openPanel() {
  await render(<FitCheckPanel listingId="shirt-id" />);
  await fireEvent.press(screen.getByRole("button", { name: "Does this fit my wardrobe?" }));
}

test("checking against my everyday wardrobe shows a verdict and reason for each group", async () => {
  await openPanel();
  await fireEvent.press(await screen.findByText("Everyday wardrobe"));

  expect(checkFit).toHaveBeenCalledWith("shirt-id", null);
  expect(await screen.findByRole("header", { name: "How it fits your wardrobe" })).toBeOnTheScreen();
  expect(screen.getByText("No")).toBeOnTheScreen();
  expect(screen.getByText("Yes")).toBeOnTheScreen();
  expect(screen.getByText("Maybe")).toBeOnTheScreen();
  expect(screen.getByText("Pink is outside your neutrals.")).toBeOnTheScreen();
});

test("checking for one moment asks which occasion and checks against it", async () => {
  await openPanel();
  await fireEvent.press(await screen.findByText("One moment"));
  await fireEvent.press(await screen.findByText("Wedding guest"));

  expect(checkFit).toHaveBeenCalledWith("shirt-id", "o1");
  expect(await screen.findByRole("header", { name: "How it fits Wedding guest" })).toBeOnTheScreen();
});

test("with no accepted rules, I'm sent to Your Fitting instead", async () => {
  jest.mocked(getRules).mockResolvedValue({ ok: true, value: [{ ...accepted, suggested: true }] });
  await openPanel();

  await fireEvent.press(await screen.findByRole("button", { name: "Take Your Fitting" }));
  expect(router.push).toHaveBeenCalledWith("/fitting");
  expect(checkFit).not.toHaveBeenCalled();
});

test("if the check fails, I see why and can try again", async () => {
  jest.mocked(checkFit).mockResolvedValue({ ok: false, message: "We couldn't check this piece. Try again." });
  await openPanel();
  await fireEvent.press(await screen.findByText("Everyday wardrobe"));

  expect(await screen.findByText("We couldn't check this piece. Try again.")).toBeOnTheScreen();
  expect(screen.getByText("Everyday wardrobe")).toBeOnTheScreen();
});
