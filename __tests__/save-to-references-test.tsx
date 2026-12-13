import { fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";

import { SaveToReferences } from "@/components/save-to-references";
import { getShopOptions } from "@/lib/listings";
import { saveToReferences } from "@/lib/references";

jest.mock("@/lib/supabase", () => ({ supabase: {} }));
jest.mock("@/lib/listings", () => ({ ...jest.requireActual("@/lib/listings"), getShopOptions: jest.fn() }));
jest.mock("@/lib/references", () => ({ ...jest.requireActual("@/lib/references"), saveToReferences: jest.fn() }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getShopOptions).mockResolvedValue({ ok: true, value: { sizes: [], colours: ["Blue", "Cream"], conditions: [], brands: [] } });
  jest.mocked(saveToReferences).mockResolvedValue({ ok: true, value: null });
});

async function saveLikingBlue() {
  const onClose = jest.fn();
  await render(<SaveToReferences myId="u1" postId="post-1" onSaved={jest.fn()} onClose={onClose} />);
  await fireEvent.press(screen.getByRole("checkbox", { name: "Colour" }));
  await fireEvent.press(screen.getByRole("button", { name: "Next" }));
  await fireEvent.press(await screen.findByRole("button", { name: "Blue" }));
  await fireEvent.press(screen.getByRole("button", { name: "Save to References" }));
  return onClose;
}

test("after saving, See References opens Wardrobe on References", async () => {
  const onClose = await saveLikingBlue();

  await fireEvent.press(await screen.findByRole("button", { name: "See References" }));
  expect(onClose).toHaveBeenCalled();
  expect(router.push).toHaveBeenCalledWith("/wardrobe?tab=References");
});

test("what I picked becomes a suggested rule, and I'm told where to find it", async () => {
  await saveLikingBlue();

  expect(await screen.findByText("You like blue.")).toBeOnTheScreen();
  expect(screen.getByText("We've added this to your rules as a suggestion.")).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole("button", { name: "See my rules" }));
  expect(router.push).toHaveBeenCalledWith("/wardrobe?tab=Rules");
});
